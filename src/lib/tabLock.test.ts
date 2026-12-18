import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canConnect } from './tabLockState';

/*
 * O caminho reserva de tabLock.ts, sem Web Locks: as abas se acertam só por mensagens.
 * Cada "aba" é uma cópia nova do módulo, e todas falam por um BroadcastChannel de mentira.
 * (O caminho com Web Locks foi conferido no navegador, com `npm run demo` em duas abas.)
 */

vi.mock('../store', () => ({ useApp: { persist: { rehydrate: () => undefined } } }));

/** Entrega a mensagem às outras abas com o mesmo canal, numa tarefa à parte, como o navegador. */
class Canal {
  static todos: Canal[] = [];
  /** aba que está abrindo agora (o módulo cria o canal ao começar) */
  static abrindo = '';
  aba = Canal.abrindo;
  fechado = false;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  constructor(readonly name: string) {
    Canal.todos.push(this);
  }
  postMessage(data: unknown) {
    const copia = structuredClone(data);
    for (const c of Canal.todos)
      if (c !== this && c.name === this.name)
        setTimeout(() => {
          if (!c.fechado) c.onmessage?.({ data: copia });
        }, 0);
  }
  close() {
    this.fechado = true;
  }
}

type Modulo = typeof import('./tabLock');

let abas: Map<string, Modulo>;
let saidas: Map<string, () => void>;
/** abas que podem estar conectadas ao Telegram agora */
let conectadas: Set<string>;
let duplicou: boolean;

beforeEach(() => {
  // O relógio também é de mentira: o id de cada aba vem da hora em que ela abriu.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('BroadcastChannel', Canal);
  Canal.todos = [];
  abas = new Map();
  saidas = new Map();
  conectadas = new Set();
  duplicou = false;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function abrir(nome: string) {
  vi.resetModules();
  Canal.abrindo = nome;
  vi.stubGlobal('addEventListener', (type: string, fn: () => void) => {
    if (type === 'pagehide') saidas.set(nome, fn);
  });
  const m: Modulo = await import('./tabLock');
  m.onRelease(async () => {
    conectadas.delete(nome);
  });
  m.useTab.subscribe((s, prev) => {
    if (!canConnect(s) || canConnect(prev)) return;
    conectadas.add(nome);
    if (conectadas.size > 1) duplicou = true;
  });
  m.startTabLock();
  abas.set(nome, m);
  return m;
}

function fechar(nome: string) {
  saidas.get(nome)?.();
  for (const c of Canal.todos) if (c.aba === nome) c.close();
  conectadas.delete(nome);
  abas.delete(nome);
}

const passar = (ms = 500) => vi.advanceTimersByTimeAsync(ms);
const papel = (nome: string) => abas.get(nome)!.useTab.getState().role;
const donas = () => [...abas].filter(([, m]) => canConnect(m.useTab.getState())).map(([nome]) => nome);

describe('tabLock sem Web Locks', () => {
  it('a primeira aba fica com a vez e a segunda espera', async () => {
    const a = await abrir('A');
    expect(papel('A')).toBe('checking');
    await passar();
    expect(donas()).toEqual(['A']);

    const b = await abrir('B');
    await passar();
    expect(b.useTab.getState()).toMatchObject({ role: 'waiting', reason: 'busy' });
    await expect(b.ensureOwner()).rejects.toBeInstanceOf(b.OtherTabError);
    await expect(a.ensureOwner()).resolves.toBeUndefined();
  });

  it('"Usar aqui" passa a vez sem as duas ficarem conectadas', async () => {
    await abrir('A');
    await passar();
    const b = await abrir('B');
    await passar();

    b.claimHere();
    expect(papel('B')).toBe('claiming');
    await passar();
    expect(donas()).toEqual(['B']);
    expect(abas.get('A')!.useTab.getState()).toMatchObject({ role: 'waiting', reason: 'taken' });
    expect(duplicou).toBe(false);
  });

  it('quem clicou em "Usar aqui" fica com a vez, mesmo com outra aba na fila', async () => {
    for (const nome of ['A', 'B', 'C']) {
      await abrir(nome);
      await passar();
    }
    abas.get('C')!.claimHere();
    await passar();
    expect(donas()).toEqual(['C']);
    expect(papel('B')).toBe('waiting');
    expect(duplicou).toBe(false);
  });

  it('ao fechar a dona, a aba mais antiga da fila assume sozinha', async () => {
    for (const nome of ['A', 'B', 'C']) {
      await abrir(nome);
      await passar();
    }
    fechar('A');
    await passar();
    expect(donas()).toEqual(['B']);
    expect(papel('C')).toBe('waiting');
  });

  it('duas abas abrindo ao mesmo tempo: só uma fica com a vez', async () => {
    await abrir('A');
    await abrir('B');
    await passar();
    expect(donas()).toHaveLength(1);
    expect(duplicou).toBe(false);
  });

  it('sem BroadcastChannel nem Web Locks, cada aba segue sozinha', async () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const a = await abrir('A');
    expect(a.useTab.getState().role).toBe('solo');
    await expect(a.ensureOwner()).resolves.toBeUndefined();
  });
});
