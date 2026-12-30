/**
 * Só uma aba do Learngram fala com o Telegram por vez. A decisão fica em tabLockState.ts; aqui,
 * a conversa com o navegador.
 *
 * A vez é um Web Lock: o navegador garante que só uma aba o segura e o solta sozinho quando ela
 * fecha. As outras abas esperam na fila e falam com a dona por um BroadcastChannel ("Usar aqui").
 * Sem Web Locks (página fora de https ou localhost, navegador antigo), o BroadcastChannel faz as
 * duas coisas, de um jeito mais simples. Sem nenhum dos dois, cada aba segue por conta própria.
 */
import { create } from 'zustand';
import { useApp } from '../store';
import {
  CHECKING,
  SOLO,
  canConnect,
  settled,
  step,
  type TabEffect,
  type TabEvent,
  type TabState,
} from './tabLockState';

const LOCK = 'learngram-telegram';
const CHANNEL = 'learngram-abas';
/** Quanto esperar a dona desconectar, depois do "Usar aqui", antes de tomar a vez à força. */
const CLAIM_MS = 8_000;
/** Teto para fechar a conexão com o Telegram ao soltar a vez. */
const DISCONNECT_MS = 5_000;
/** Sem Web Locks: quanto esperar a resposta da dona ao abrir. */
const ASK_MS = 300;

export const OTHER_TAB_MESSAGE = 'O Learngram está aberto em outra aba. Clique em “Usar aqui” para usar nesta.';

/** Esta aba está sem a vez: outra aba do Learngram é que fala com o Telegram agora. */
export class OtherTabError extends Error {
  constructor() {
    super(OTHER_TAB_MESSAGE);
    this.name = 'OtherTabError';
  }
}

/** Situação desta aba. Antes de `startTabLock`, cada aba segue por conta própria (`solo`). */
export const useTab = create<TabState>(() => SOLO);

/** Esta aba pode falar com o Telegram agora. */
export const tabCanConnect = () => canConnect(useTab.getState());

/** Espera a aba saber se tem a vez e recusa com OtherTabError se não tiver. */
export async function ensureOwner(): Promise<void> {
  let s = useTab.getState();
  if (!settled(s))
    s = await new Promise<TabState>((resolve) => {
      const stop = useTab.subscribe((next) => {
        if (!settled(next)) return;
        stop();
        resolve(next);
      });
    });
  if (!canConnect(s)) throw new OtherTabError();
}

const closers: (() => Promise<void>)[] = [];

/** Registra o que fecha a conexão com o Telegram quando esta aba precisar soltar a vez. */
export function onRelease(close: () => Promise<void>) {
  closers.push(close);
}

/** "Usar aqui": pede a vez à aba que está com ela. */
export function claimHere() {
  dispatch({ type: 'claim' });
}

// ---------- mensagens entre as abas ----------

type Message =
  | { type: 'claim'; from: string }
  | { type: 'owner'; from: string }
  // Só sem Web Locks:
  /** "alguma aba está com a vez?" (o id desempata abas que abrem juntas: a mais antiga fica) */
  | { type: 'ask'; from: string }
  /** resposta da dona */
  | { type: 'mine' }
  /** a dona soltou a vez para quem pediu */
  | { type: 'free'; to?: string }
  /** a dona fechou */
  | { type: 'bye' };

/** Ids crescem com a hora de abrir: comparados como texto, o menor é o da aba mais antiga. */
const id = `${Date.now().toString(36).padStart(10, '0')}-${Math.random().toString(36).slice(2, 10)}`;
let channel: BroadcastChannel | null = null;

function post(m: Message) {
  try {
    channel?.postMessage(m);
  } catch {
    /* canal fechado: as outras abas se acertam pelo lock */
  }
}

// ---------- a vez ----------

interface Transport {
  /** Ao abrir: dá `granted` ou `busy`. */
  start(): void;
  /** Entra na fila: dá `granted` quando a vez chegar. */
  queue(): void;
  release(): void;
  /** Toma a vez à força: dá `granted`. */
  steal(): void;
  /** Mensagem de outra aba. */
  message?(m: Message): void;
  /** A aba está fechando. */
  close?(): void;
}

function webLocks(locks: LockManager): Transport {
  /** Solta a vez que esta aba segura. */
  let held: (() => void) | null = null;
  /** Pedido na fila (para cancelar ao tomar a vez à força). */
  let pending: AbortController | null = null;

  function request(options: LockOptions, onGrant?: () => void) {
    let granted = false;
    let letGo = false;
    let finish = () => {};
    const release = () => {
      letGo = true;
      finish();
    };
    locks
      .request(LOCK, options, (lock) => {
        if (!lock) return dispatch({ type: 'busy' });
        granted = true;
        onGrant?.();
        return new Promise<void>((resolve) => {
          finish = resolve;
          held = release;
          dispatch({ type: 'granted' });
        });
      })
      .catch(() => {
        if (!granted) {
          // Pedido cancelado por esta aba (ao tomar a vez à força): nada a fazer.
          if (options.ifAvailable) dispatch({ type: 'unavailable' });
          return;
        }
        if (letGo) return;
        // Outra aba tomou a vez à força.
        if (held === release) held = null;
        finish();
        dispatch({ type: 'lost' });
      });
  }

  return {
    start: () => request({ ifAvailable: true }),
    queue() {
      if (pending) return;
      const ctrl = new AbortController();
      pending = ctrl;
      request({ signal: ctrl.signal }, () => {
        if (pending === ctrl) pending = null;
      });
    },
    release() {
      const h = held;
      held = null;
      h?.();
    },
    steal() {
      pending?.abort();
      pending = null;
      request({ steal: true });
    },
  };
}

function channelOnly(): Transport {
  let holding = false;
  let queued = false;
  /** Quem pediu a vez por último: é para ela que a dona solta. */
  let claimant: string | undefined;
  /** Pergunta em andamento; `lost` se outra aba respondeu que está com a vez ou abriu antes. */
  let asking: { lost: boolean } | null = null;

  const take = () => {
    holding = true;
    queued = false;
    dispatch({ type: 'granted' });
  };

  function ask(atStart: boolean) {
    if (asking) return;
    const round = { lost: false };
    asking = round;
    post({ type: 'ask', from: id });
    setTimeout(() => {
      asking = null;
      if (!round.lost) take();
      else if (atStart) dispatch({ type: 'busy' });
    }, ASK_MS);
  }

  return {
    start: () => ask(true),
    queue() {
      queued = true;
    },
    release() {
      if (!holding) return;
      holding = false;
      post({ type: 'free', to: claimant });
    },
    steal: () => queueMicrotask(take),
    message(m) {
      if (m.type === 'ask') {
        // Respondem a dona, quem pediu a vez (ela está para chegar) e a aba mais antiga que
        // também está perguntando: a mais nova pode ter aberto depois da pergunta dela.
        const older = asking && !asking.lost && id < m.from;
        if (holding || older || useTab.getState().role === 'claiming') post({ type: 'mine' });
        else if (asking && m.from < id) asking.lost = true;
      } else if (m.type === 'mine') {
        if (asking) asking.lost = true;
      } else if (m.type === 'claim') claimant = m.from;
      else if (m.type === 'free') {
        if (m.to === id && useTab.getState().role === 'claiming') take();
      } else if (m.type === 'bye') {
        // A dona fechou: as abas da fila perguntam de novo, e a mais antiga fica com a vez.
        if (queued && !holding) ask(false);
      }
    },
    close() {
      if (holding) post({ type: 'bye' });
    },
  };
}

let transport: Transport | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function dispatch(event: TabEvent) {
  const prev = useTab.getState();
  const { state, effects } = step(prev, event);
  if (prev.role === 'claiming' && state.role !== 'claiming') clearTimeout(timer);
  // Relê o progresso antes de mudar a situação: o app já abre com o que a outra aba salvou.
  if (effects.includes('reload')) void useApp.persist.rehydrate();
  if (state !== prev) useTab.setState(state, true);
  for (const effect of effects) run(effect);
}

function run(effect: TabEffect) {
  switch (effect) {
    case 'queue':
      return transport?.queue();
    case 'release':
      return transport?.release();
    case 'steal':
      return transport?.steal();
    case 'disconnect':
      return void disconnect();
    case 'announceClaim':
      return post({ type: 'claim', from: id });
    case 'announceOwner':
      return post({ type: 'owner', from: id });
    case 'startTimer':
      clearTimeout(timer);
      // Sem canal não há como pedir: toma a vez logo.
      timer = setTimeout(() => dispatch({ type: 'timeout' }), channel ? CLAIM_MS : 0);
      return;
    case 'reload':
      return; // feito em dispatch, antes de mudar a situação
  }
}

/** Fecha a conexão com o Telegram (com um teto de tempo) e avisa que pode soltar a vez. */
async function disconnect() {
  await Promise.race([
    Promise.all(closers.map((close) => close().catch(() => {}))),
    new Promise((resolve) => setTimeout(resolve, DISCONNECT_MS)),
  ]);
  dispatch({ type: 'disconnected' });
}

let started = false;

/** Começa a combinar com as outras abas quem fala com o Telegram. Chamado uma vez, ao abrir o app. */
export function startTabLock() {
  if (started) return;
  started = true;
  const locks = 'locks' in navigator ? navigator.locks : undefined;
  const hasChannel = typeof BroadcastChannel !== 'undefined';
  if (!locks && !hasChannel) return;

  transport = locks ? webLocks(locks) : channelOnly();
  if (hasChannel) {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (e: MessageEvent<Message>) => {
      const m = e.data;
      transport?.message?.(m);
      if (m.type === 'claim') dispatch({ type: 'otherClaim' });
      else if (m.type === 'owner') dispatch({ type: 'otherOwner' });
    };
  }
  addEventListener('pagehide', () => transport?.close?.());
  useTab.setState(CHECKING, true);
  transport.start();
}
