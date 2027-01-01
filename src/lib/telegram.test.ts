import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
  connect: (): Promise<boolean> => Promise.resolve(true),
  authorized: (): Promise<boolean> => Promise.resolve(true),
  invoke: (): Promise<unknown> => Promise.resolve(true),
  invoked: [] as string[],
  destroyed: 0,
}));

vi.mock('telegram', async (original) => {
  class TelegramClient {
    _exportedSenderPromises = new Map();
    setLogLevel() {}
    connect() {
      return fake.connect();
    }
    isUserAuthorized() {
      return fake.authorized();
    }
    invoke(request: { className: string }) {
      fake.invoked.push(request.className);
      return fake.invoke();
    }
    async destroy() {
      fake.destroyed++;
    }
    _borrowExportedSender() {
      return Promise.resolve(undefined);
    }
  }
  return { ...(await original<typeof import('telegram')>()), TelegramClient };
});

vi.mock('telegram/sessions', () => ({
  StringSession: class {
    save() {
      return 'sessao';
    }
  },
}));

const never = () => new Promise<never>(() => {});
const rpcError = (errorMessage: string) => Object.assign(new Error(errorMessage), { errorMessage });

async function open() {
  vi.resetModules();
  const { useApp } = await import('../store');
  const tg = await import('./telegram');
  useApp.setState({ apiId: 1, apiHash: 'x', session: 'sessao', me: { name: 'Ana' } });
  return { tg, session: () => useApp.getState().session };
}

beforeEach(() => {
  vi.useFakeTimers();
  fake.connect = () => Promise.resolve(true);
  fake.authorized = () => Promise.resolve(true);
  fake.invoke = () => Promise.resolve(true);
  fake.invoked = [];
  fake.destroyed = 0;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('getClient', () => {
  it('avisa que está sem conexão quando o WebSocket não abre e mantém a sessão', async () => {
    fake.connect = () => Promise.resolve(false);
    const { tg, session } = await open();
    const error = await tg.getClient().catch((e: unknown) => e);
    expect(tg.friendlyError(error)).toMatch(/^Sem conexão com o Telegram/);
    expect(fake.destroyed).toBeGreaterThan(0);
    expect(session()).toBe('sessao');
  });

  it('desiste quando a conexão nunca responde, antes dos 90 s do service worker', async () => {
    fake.connect = never;
    const { tg, session } = await open();
    const result = tg.getClient().catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(tg.friendlyError(await result)).toMatch(/^Sem conexão com o Telegram/);
    expect(session()).toBe('sessao');
  });

  it('conecta de novo na tentativa seguinte', async () => {
    fake.connect = () => Promise.resolve(false);
    const { tg } = await open();
    await expect(tg.getClient()).rejects.toThrow();
    fake.connect = () => Promise.resolve(true);
    await expect(tg.getClient()).resolves.toBeDefined();
  });
});

describe('LoginFlow.sendCode', () => {
  const sent = async (type: 'SentCodeTypeApp' | 'SentCodeTypeSms', length: number) => {
    const { Api } = await import('telegram');
    return new Api.auth.SentCode({ type: new Api.auth[type]({ length }), phoneCodeHash: 'hash' });
  };

  it.each([5, 6])('informa o tamanho do código que o Telegram enviou (%i dígitos)', async (length) => {
    const { tg } = await open();
    fake.invoke = () => sent('SentCodeTypeApp', length);
    const flow = new tg.LoginFlow(1, 'x');
    await expect(flow.sendCode('+55 11 91234-5678')).resolves.toEqual({ viaApp: true, length });
    expect(fake.invoked).toEqual(['auth.SendCode']);
  });

  it('diferencia o código enviado por SMS', async () => {
    const { tg } = await open();
    fake.invoke = () => sent('SentCodeTypeSms', 6);
    await expect(new tg.LoginFlow(1, 'x').sendCode('+5511912345678')).resolves.toEqual({ viaApp: false, length: 6 });
  });

  it('pede o código de novo uma vez quando o Telegram reinicia o login', async () => {
    const { tg } = await open();
    fake.invoke = () =>
      fake.invoked.length === 1 ? Promise.reject(rpcError('AUTH_RESTART')) : sent('SentCodeTypeApp', 6);
    await expect(new tg.LoginFlow(1, 'x').sendCode('+5511912345678')).resolves.toMatchObject({ length: 6 });
    expect(fake.invoked).toEqual(['auth.SendCode', 'auth.SendCode']);
  });
});

describe('logout', () => {
  it('encerra a sessão no Telegram e limpa o navegador', async () => {
    const { tg, session } = await open();
    await expect(tg.logout()).resolves.toBe(true);
    expect(fake.invoked).toEqual(['auth.LogOut']);
    expect(fake.destroyed).toBe(1);
    expect(session()).toBeUndefined();
  });

  it('limpa o navegador mesmo quando a conexão nunca responde', async () => {
    fake.connect = never;
    const { tg, session } = await open();
    const result = tg.logout();
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(result).resolves.toBe(false);
    expect(fake.destroyed).toBe(1);
    expect(session()).toBeUndefined();
  });

  it('limpa o navegador quando o pedido para sair fica sem resposta', async () => {
    fake.invoke = never;
    const { tg, session } = await open();
    const result = tg.logout();
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(result).resolves.toBe(false);
    expect(session()).toBeUndefined();
  });

  it('não pede para encerrar uma sessão que o Telegram já encerrou', async () => {
    fake.invoke = () => Promise.reject(rpcError('SESSION_REVOKED'));
    const { tg, session } = await open();
    await expect(tg.logout()).resolves.toBe(true);
    expect(session()).toBeUndefined();
  });
});
