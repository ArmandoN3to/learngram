/**
 * Quem fala com o Telegram: só uma aba do Learngram por vez, a "dona da vez".
 *
 * Todas as abas do mesmo navegador usam a mesma sessão (ela fica no localStorage). Duas conexões
 * com a mesma sessão ao mesmo tempo podem fazer o Telegram encerrá-la (AUTH_KEY_DUPLICATED), e a
 * pessoa teria de entrar de novo. Então a primeira aba fica com a vez; as outras mostram um aviso
 * com "Usar aqui" e esperam na fila (se a dona fechar, a próxima assume sozinha).
 *
 * Aqui fica só a decisão, sem navegador: o que cada aba faz quando algo acontece (`step`). Quem
 * conversa com o navegador (Web Locks, BroadcastChannel) e com o Telegram é tabLock.ts.
 */

export type TabRole =
  /** sem como combinar com as outras abas (navegador sem Web Locks nem BroadcastChannel): usa o Telegram */
  | 'solo'
  /** acabou de abrir: vendo se outra aba já está com a vez */
  | 'checking'
  /** esta aba está com a vez e pode falar com o Telegram */
  | 'owner'
  /** outra aba está com a vez: esta mostra o aviso e espera na fila */
  | 'waiting'
  /** a pessoa clicou em "Usar aqui": esperando a dona desconectar e soltar a vez */
  | 'claiming'
  /** outra aba pediu a vez: esta está desconectando para soltá-la */
  | 'releasing';

export interface TabState {
  role: TabRole;
  /**
   * Por que esta aba está sem a vez: `busy` quando outra aba já estava aberta; `taken` quando
   * outra aba pediu a vez desta.
   */
  reason?: 'busy' | 'taken';
  /** Outra aba clicou em "Usar aqui" e ainda não assumiu: se a vez cair nesta, ela passa adiante. */
  otherClaim: boolean;
}

export type TabEvent =
  /** o navegador deu a vez a esta aba */
  | { type: 'granted' }
  /** ao abrir, outra aba já estava com a vez */
  | { type: 'busy' }
  /** a pessoa clicou em "Usar aqui" nesta aba */
  | { type: 'claim' }
  /** outra aba clicou em "Usar aqui" */
  | { type: 'otherClaim' }
  /** outra aba assumiu a vez */
  | { type: 'otherOwner' }
  /** a vez foi tirada à força desta aba (a outra cansou de esperar) */
  | { type: 'lost' }
  /** esta aba terminou de fechar a conexão com o Telegram */
  | { type: 'disconnected' }
  /** a dona não soltou a vez a tempo depois do "Usar aqui" */
  | { type: 'timeout' }
  /** o navegador recusou o pedido da vez ao abrir (ex.: página dentro de um iframe isolado) */
  | { type: 'unavailable' };

export type TabEffect =
  /** entrar na fila: recebe a vez quando a dona soltar ou fechar */
  | 'queue'
  /** soltar a vez */
  | 'release'
  /** fechar a conexão com o Telegram (e avisar com `disconnected` quando terminar) */
  | 'disconnect'
  /** tomar a vez à força */
  | 'steal'
  /** avisar as outras abas: "quero usar aqui" */
  | 'announceClaim'
  /** avisar as outras abas: "assumi" */
  | 'announceOwner'
  /** reler o progresso que a outra aba salvou enquanto esta esperava */
  | 'reload'
  /** começar (ou recomeçar) a contar o tempo para a dona soltar a vez */
  | 'startTimer';

export interface TabStep {
  state: TabState;
  effects: TabEffect[];
}

/** Antes de começar, ou sem como combinar com as outras abas. */
export const SOLO: TabState = { role: 'solo', otherClaim: false };
/** Ao abrir, num navegador que permite combinar com as outras abas. */
export const CHECKING: TabState = { role: 'checking', otherClaim: false };

/** Esta aba pode falar com o Telegram. */
export const canConnect = (s: TabState) => s.role === 'owner' || s.role === 'solo';

/** Já se sabe se esta aba vai ter a vez (não está abrindo nem pedindo a vez). */
export const settled = (s: TabState) => s.role !== 'checking' && s.role !== 'claiming';

/** Esta aba estava sem a vez e acabou de assumir (a outra fechou, ou a pessoa clicou em "Usar aqui"). */
export const tookOver = (prev: TabState, next: TabState) =>
  canConnect(next) && (prev.role === 'waiting' || prev.role === 'claiming');

const same = (state: TabState): TabStep => ({ state, effects: [] });

/** O que esta aba passa a ser, e o que precisa fazer, quando `event` acontece. */
export function step(state: TabState, event: TabEvent): TabStep {
  const { role } = state;
  if (role === 'solo') return same(state);

  // Avisos das outras abas valem em qualquer situação, menos nas que tratam deles abaixo.
  if (event.type === 'otherClaim' && role !== 'owner') return same({ ...state, otherClaim: true });
  if (event.type === 'otherOwner' && role !== 'owner' && role !== 'claiming')
    return same({ ...state, otherClaim: false });

  switch (role) {
    case 'checking':
      if (event.type === 'granted') return { state: { role: 'owner', otherClaim: false }, effects: ['announceOwner'] };
      if (event.type === 'busy') return { state: { ...state, role: 'waiting', reason: 'busy' }, effects: ['queue'] };
      // Sem como combinar com as outras abas: melhor usar o Telegram do que travar o app.
      if (event.type === 'unavailable') return same(SOLO);
      return same(state);

    case 'owner':
      // Outra aba pediu a vez, assumiu à força ou a tirou desta: fecha a conexão antes de soltar.
      if (event.type === 'otherClaim' || event.type === 'otherOwner' || event.type === 'lost')
        return {
          state: { role: 'releasing', reason: 'taken', otherClaim: event.type === 'otherClaim' },
          effects: ['disconnect'],
        };
      return same(state);

    case 'releasing':
      // Só solta a vez com a conexão já fechada: assim as duas abas nunca ficam conectadas juntas.
      if (event.type === 'disconnected') return { state: { ...state, role: 'waiting' }, effects: ['release', 'queue'] };
      return same(state);

    case 'waiting':
      if (event.type === 'granted') {
        // A vez chegou, mas outra aba pediu para usar: passa adiante e volta para o fim da fila.
        // Uma vez só: se a vez voltar, quem pediu fechou a aba antes de assumir, e esta fica com ela.
        if (state.otherClaim) return { state: { ...state, otherClaim: false }, effects: ['release', 'queue'] };
        return { state: { role: 'owner', otherClaim: false }, effects: ['reload', 'announceOwner'] };
      }
      if (event.type === 'claim')
        return { state: { ...state, role: 'claiming', otherClaim: false }, effects: ['announceClaim', 'startTimer'] };
      return same(state);

    case 'claiming':
      if (event.type === 'granted')
        return { state: { role: 'owner', otherClaim: false }, effects: ['reload', 'announceOwner'] };
      if (event.type === 'timeout') return { state, effects: ['steal'] };
      // Outra aba assumiu antes (também clicou em "Usar aqui"): pede a vez a ela.
      if (event.type === 'otherOwner')
        return { state: { ...state, otherClaim: false }, effects: ['announceClaim', 'startTimer'] };
      return same(state);
  }
}
