import { describe, expect, it } from 'vitest';
import {
  CHECKING,
  SOLO,
  canConnect,
  settled,
  step,
  tookOver,
  type TabEvent,
  type TabRole,
  type TabState,
} from './tabLockState';

const em = (role: TabRole, extra: Partial<TabState> = {}): TabState => ({ role, otherClaim: false, ...extra });

describe('step: uma aba', () => {
  it('abre com a vez quando não há outra aba', () => {
    expect(step(CHECKING, { type: 'granted' })).toEqual({ state: em('owner'), effects: ['announceOwner'] });
  });

  it('abre esperando na fila quando outra aba já está com a vez', () => {
    expect(step(CHECKING, { type: 'busy' })).toEqual({
      state: em('waiting', { reason: 'busy' }),
      effects: ['queue'],
    });
  });

  it('sem como combinar com as outras abas, segue sozinha', () => {
    expect(step(CHECKING, { type: 'unavailable' }).state).toEqual(SOLO);
    for (const type of ['granted', 'busy', 'claim', 'otherClaim', 'otherOwner', 'lost', 'timeout'] as const)
      expect(step(SOLO, { type })).toEqual({ state: SOLO, effects: [] });
  });

  it('a dona só solta a vez depois de fechar a conexão', () => {
    const pedido = step(em('owner'), { type: 'otherClaim' });
    expect(pedido).toEqual({
      state: em('releasing', { reason: 'taken', otherClaim: true }),
      effects: ['disconnect'],
    });
    expect(canConnect(pedido.state)).toBe(false);
    expect(step(pedido.state, { type: 'disconnected' })).toEqual({
      state: em('waiting', { reason: 'taken', otherClaim: true }),
      effects: ['release', 'queue'],
    });
  });

  it('a dona que perde a vez à força fecha a conexão', () => {
    for (const type of ['lost', 'otherOwner'] as const)
      expect(step(em('owner'), { type })).toEqual({
        state: em('releasing', { reason: 'taken' }),
        effects: ['disconnect'],
      });
  });

  it('a dona ignora o próprio "Usar aqui" e vezes repetidas', () => {
    for (const type of ['claim', 'granted', 'busy', 'timeout', 'disconnected'] as const)
      expect(step(em('owner'), { type })).toEqual({ state: em('owner'), effects: [] });
  });

  it('"Usar aqui" avisa a dona e começa a contar o tempo', () => {
    expect(step(em('waiting', { reason: 'busy', otherClaim: true }), { type: 'claim' })).toEqual({
      state: em('claiming', { reason: 'busy' }),
      effects: ['announceClaim', 'startTimer'],
    });
  });

  it('ao assumir depois de esperar, relê o progresso que a outra aba salvou', () => {
    for (const role of ['waiting', 'claiming'] as const)
      expect(step(em(role, { reason: 'busy' }), { type: 'granted' })).toEqual({
        state: em('owner'),
        effects: ['reload', 'announceOwner'],
      });
  });

  it('com outra aba pedindo a vez, a da fila passa adiante uma vez só', () => {
    const passa = step(em('waiting', { reason: 'busy', otherClaim: true }), { type: 'granted' });
    expect(passa).toEqual({ state: em('waiting', { reason: 'busy' }), effects: ['release', 'queue'] });
    expect(step(passa.state, { type: 'granted' }).state.role).toBe('owner');
  });

  it('a dona que não solta a tempo perde a vez à força', () => {
    expect(step(em('claiming'), { type: 'timeout' })).toEqual({ state: em('claiming'), effects: ['steal'] });
  });

  it('se outra aba assumir antes, pede a vez a ela', () => {
    expect(step(em('claiming', { otherClaim: true }), { type: 'otherOwner' })).toEqual({
      state: em('claiming'),
      effects: ['announceClaim', 'startTimer'],
    });
  });

  it('guarda e esquece os pedidos das outras abas', () => {
    for (const role of ['checking', 'waiting', 'claiming', 'releasing'] as const) {
      const pediu = step(em(role), { type: 'otherClaim' });
      expect(pediu).toEqual({ state: em(role, { otherClaim: true }), effects: [] });
      if (role !== 'claiming') expect(step(pediu.state, { type: 'otherOwner' }).state.otherClaim).toBe(false);
    }
  });
});

describe('situação da aba', () => {
  it('só a dona (ou uma aba sozinha) fala com o Telegram', () => {
    const pode = (['solo', 'checking', 'owner', 'waiting', 'claiming', 'releasing'] as const).filter((r) =>
      canConnect(em(r)),
    );
    expect(pode).toEqual(['solo', 'owner']);
  });

  it('abrindo ou pedindo a vez, ainda não se sabe', () => {
    expect(settled(em('checking'))).toBe(false);
    expect(settled(em('claiming'))).toBe(false);
    expect(settled(em('waiting'))).toBe(true);
    expect(settled(em('owner'))).toBe(true);
  });

  it('assumir é passar de sem a vez para dona', () => {
    expect(tookOver(em('waiting'), em('owner'))).toBe(true);
    expect(tookOver(em('claiming'), em('owner'))).toBe(true);
    expect(tookOver(CHECKING, em('owner'))).toBe(false);
    expect(tookOver(em('owner'), em('releasing'))).toBe(false);
  });
});

// ---------- várias abas ----------

interface Aba {
  nome: string;
  state: TabState;
  aberta: boolean;
  /** pode estar conectada ao Telegram (de quando passou a poder falar com ele até fechar a conexão) */
  conectada: boolean;
  /** quantas vezes passou a poder falar com o Telegram */
  vezes: number;
  releituras: number;
  /** não recebe as mensagens das outras abas (travada) */
  surda?: boolean;
}

/**
 * O navegador de mentira: um Web Lock (uma dona, fila em ordem, `steal`, solto ao fechar a aba)
 * e um BroadcastChannel. Tudo acontece em tarefas, na ordem em que foi pedido.
 */
class Navegador {
  abas: Aba[] = [];
  dona: Aba | null = null;
  fila: Aba[] = [];
  tarefas: (() => void)[] = [];
  /** alguma hora duas abas estiveram conectadas ao mesmo tempo */
  duplicou = false;

  abrir(nome: string) {
    const aba: Aba = { nome, state: CHECKING, aberta: true, conectada: false, vezes: 0, releituras: 0 };
    this.abas.push(aba);
    this.depois(() => {
      const livre = !this.dona && !this.fila.length;
      if (livre) this.dona = aba;
      this.enviar(aba, { type: livre ? 'granted' : 'busy' });
    });
    return aba;
  }

  fechar(aba: Aba) {
    aba.aberta = false;
    aba.conectada = false;
    this.fila = this.fila.filter((a) => a !== aba);
    if (this.dona === aba) {
      this.dona = null;
      this.depois(() => this.darVez());
    }
  }

  enviar(aba: Aba, event: TabEvent) {
    if (!aba.aberta) return;
    const antes = aba.state;
    const { state, effects } = step(antes, event);
    aba.state = state;
    if (canConnect(state) && !canConnect(antes)) {
      aba.conectada = true;
      aba.vezes++;
    }
    for (const e of effects) this.efeito(aba, e);
    if (this.abas.filter((a) => a.aberta && a.conectada).length > 1) this.duplicou = true;
  }

  private efeito(aba: Aba, e: ReturnType<typeof step>['effects'][number]) {
    switch (e) {
      case 'queue':
        if (!this.fila.includes(aba)) this.fila.push(aba);
        return this.depois(() => this.darVez());
      case 'release':
        if (this.dona !== aba) return;
        this.dona = null;
        return this.depois(() => this.darVez());
      case 'steal': {
        const antiga = this.dona;
        this.fila = this.fila.filter((a) => a !== aba);
        this.dona = aba;
        if (antiga && antiga !== aba) this.depois(() => this.enviar(antiga, { type: 'lost' }));
        return this.depois(() => this.enviar(aba, { type: 'granted' }));
      }
      case 'disconnect':
        return this.depois(() => {
          aba.conectada = false;
          this.enviar(aba, { type: 'disconnected' });
        });
      case 'announceClaim':
        return this.avisar(aba, 'otherClaim');
      case 'announceOwner':
        return this.avisar(aba, 'otherOwner');
      case 'reload':
        aba.releituras++;
        return;
      case 'startTimer':
        return; // o teste dispara o `timeout` quando quiser
    }
  }

  private darVez() {
    if (this.dona || !this.fila.length) return;
    const proxima = this.fila.shift()!;
    this.dona = proxima;
    this.enviar(proxima, { type: 'granted' });
  }

  private avisar(de: Aba, type: 'otherClaim' | 'otherOwner') {
    for (const aba of this.abas) if (aba !== de && !aba.surda) this.depois(() => this.enviar(aba, { type }));
  }

  private depois(tarefa: () => void) {
    this.tarefas.push(tarefa);
  }

  /** Roda tudo o que estiver pendente (e falha se as abas ficarem passando a vez sem parar). */
  rodar() {
    for (let n = 0; this.tarefas.length; n++) {
      if (n > 1000) throw new Error('as abas não se acertam');
      this.tarefas.shift()!();
    }
  }

  donas() {
    return this.abas.filter((a) => a.aberta && canConnect(a.state)).map((a) => a.nome);
  }
}

function abrir(...nomes: string[]) {
  const nav = new Navegador();
  const abas = nomes.map((n) => {
    const aba = nav.abrir(n);
    nav.rodar();
    return aba;
  });
  return { nav, abas };
}

describe('várias abas', () => {
  it('a primeira aba fica com a vez e a segunda mostra o aviso', () => {
    const {
      nav,
      abas: [a, b],
    } = abrir('A', 'B');
    expect(nav.donas()).toEqual(['A']);
    expect(a.releituras).toBe(0);
    expect(b.state).toEqual(em('waiting', { reason: 'busy' }));
  });

  it('"Usar aqui" troca a dona sem as duas ficarem conectadas juntas', () => {
    const {
      nav,
      abas: [a, b],
    } = abrir('A', 'B');
    nav.enviar(b, { type: 'claim' });
    nav.rodar();
    expect(nav.donas()).toEqual(['B']);
    expect(a.state).toEqual(em('waiting', { reason: 'taken' }));
    expect(b.releituras).toBe(1);
    expect(nav.duplicou).toBe(false);

    // E dá para voltar.
    nav.enviar(a, { type: 'claim' });
    nav.rodar();
    expect(nav.donas()).toEqual(['A']);
    expect(nav.duplicou).toBe(false);
  });

  it('ao fechar a dona, a próxima da fila assume sozinha', () => {
    const {
      nav,
      abas: [a, b, c],
    } = abrir('A', 'B', 'C');
    nav.fechar(a);
    nav.rodar();
    expect(nav.donas()).toEqual(['B']);
    expect(b.releituras).toBe(1);
    expect(c.state.role).toBe('waiting');
  });

  it('quem clicou em "Usar aqui" fica com a vez, mesmo atrás na fila', () => {
    const {
      nav,
      abas: [, b, c],
    } = abrir('A', 'B', 'C');
    nav.enviar(c, { type: 'claim' });
    nav.rodar();
    expect(nav.donas()).toEqual(['C']);
    expect(b.vezes).toBe(0);
    expect(nav.duplicou).toBe(false);
  });

  it('se quem pediu a vez fechar antes de assumir, as outras não ficam passando a vez', () => {
    const {
      nav,
      abas: [, , c],
    } = abrir('A', 'B', 'C');
    nav.enviar(c, { type: 'claim' });
    nav.fechar(c);
    nav.rodar();
    expect(nav.donas()).toHaveLength(1);
    expect(nav.duplicou).toBe(false);
  });

  it('duas abas clicam em "Usar aqui" juntas: só uma fica com a vez', () => {
    const {
      nav,
      abas: [a, b, c],
    } = abrir('A', 'B', 'C');
    nav.enviar(b, { type: 'claim' });
    nav.enviar(c, { type: 'claim' });
    nav.rodar();
    expect(nav.donas()).toHaveLength(1);
    expect([a, b, c].filter((x) => x.state.role === 'claiming')).toEqual([]);
    expect(nav.duplicou).toBe(false);
  });

  it('a dona travada perde a vez quando o tempo acaba, e fecha a conexão ao voltar', () => {
    const {
      nav,
      abas: [a, b],
    } = abrir('A', 'B');
    a.surda = true;
    nav.enviar(b, { type: 'claim' });
    nav.rodar();
    expect(nav.donas()).toEqual(['A']);
    expect(b.state.role).toBe('claiming');

    nav.enviar(b, { type: 'timeout' });
    nav.rodar();
    expect(nav.donas()).toEqual(['B']);
    expect(a.state).toEqual(em('waiting', { reason: 'taken' }));
    expect(a.conectada).toBe(false);
  });

  it('a aba que soltou a vez assume de novo quando a outra fecha', () => {
    const {
      nav,
      abas: [a, b],
    } = abrir('A', 'B');
    nav.enviar(b, { type: 'claim' });
    nav.rodar();
    nav.fechar(b);
    nav.rodar();
    expect(nav.donas()).toEqual(['A']);
    expect(a.releituras).toBe(1);
  });
});
