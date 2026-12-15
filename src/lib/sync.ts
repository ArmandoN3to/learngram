/**
 * Sincronização entre aparelhos sem servidor: os cursos e o progresso vão para um arquivo nas
 * Mensagens Salvas da própria conta do Telegram (ver `uploadSyncFile` em telegram.ts).
 *
 * Cada sincronização baixa o arquivo, junta com o que está neste aparelho (syncData.ts), aplica
 * o resultado aqui e grava de volta se algo mudou. Ela roda ao abrir o app, ao voltar para a aba,
 * alguns segundos depois de uma mudança importante (concluir aula, adicionar ou remover curso) e
 * de tempos em tempos enquanto a aula toca, para levar a posição do vídeo.
 */
import { create } from 'zustand';
import { notifications } from '@mantine/notifications';
import { useApp, type State } from '../store';
import {
  SyncSchemaError,
  emptySyncData,
  mergeSyncData,
  parseSyncData,
  sameSyncData,
  snapshotOf,
  type SyncData,
} from './syncData';

/** O GramJS é pesado: só carrega se a sincronização estiver ligada. */
const telegram = () => import('./telegram');

/** Espera depois de concluir uma aula ou mexer nos cursos. */
const URGENT_MS = 5_000;
/** Espera depois de só a posição do vídeo mudar (ela muda a cada 4 segundos enquanto a aula toca). */
const LAZY_MS = 120_000;
/** Ao voltar para a aba, busca o progresso dos outros aparelhos se a última vez foi há mais que isto. */
const STALE_MS = 60_000;
/** Com a aba aberta e parada, confere os outros aparelhos a cada... */
const POLL_MS = 5 * 60_000;

export interface SyncStatus {
  state: 'idle' | 'syncing' | 'ok' | 'error';
  /** quando terminou a última sincronização que deu certo */
  lastAt?: number;
  error?: string;
}

const META_KEY = 'learngram-sync';

interface Meta {
  msgId?: number;
  lastAt?: number;
}

function readMeta(): Meta {
  try {
    return JSON.parse(localStorage.getItem(META_KEY) ?? '{}') as Meta;
  } catch {
    return {};
  }
}

function writeMeta(m: Meta) {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(m));
  } catch {
    /* sem localStorage: só perde o atalho para achar a mensagem */
  }
}

export const useSyncStatus = create<SyncStatus>(() => ({ state: 'idle', lastAt: readMeta().lastAt }));

/** Último conteúdo visto no Telegram, para não baixar de novo um arquivo que não mudou. */
let remote: { msgId: number; version: number; data: SyncData } | null = null;
let applying = false;

/** Junta `data` com o estado atual e aplica aqui, se mudar algo. */
function apply(data: SyncData) {
  const s = useApp.getState();
  const local = snapshotOf(s);
  const merged = mergeSyncData(local, data);
  if (sameSyncData(merged, local)) return;
  const gone = s.courses.filter((c) => !merged.courses.some((m) => m.id === c.id)).map((c) => c.id);
  applying = true;
  try {
    useApp.setState({ courses: merged.courses, removed: merged.removed, progress: merged.progress });
  } finally {
    applying = false;
  }
  // Curso removido em outro aparelho: apaga também as aulas guardadas aqui.
  if (gone.length)
    import('./useCourse').then(({ forgetCourseCache }) => gone.forEach((id) => forgetCourseCache(id).catch(() => {})));
}

async function runOnce() {
  const { sync, session } = useApp.getState();
  if (!sync || !session) return;
  const previous = useSyncStatus.getState().state;
  useSyncStatus.setState({ state: 'syncing', error: undefined });
  try {
    const tg = await telegram();
    // A primeira vez desde que o app abriu procura todas as cópias, para achar uma criada por
    // outro aparelho ao mesmo tempo. Depois basta conferir a mensagem conhecida.
    const files = await tg.listSyncFiles(readMeta().msgId, !remote);

    // Lê todas as cópias (normalmente uma só) e junta com o que há aqui.
    const copies: { msgId: number; version: number; data: SyncData }[] = [];
    for (const f of files) {
      const cached = remote && remote.msgId === f.msgId && remote.version === f.version ? remote.data : null;
      let data = cached;
      if (!data) {
        // Falha ao baixar (rede, Telegram) interrompe tudo: regravar agora apagaria o progresso dos outros aparelhos.
        const text = await tg.downloadSyncFile(f.msgId);
        try {
          data = parseSyncData(JSON.parse(text));
        } catch (e) {
          // Formato mais novo: parar é melhor que sobrescrever com menos dados.
          if (e instanceof SyncSchemaError) throw e;
          console.warn('Learngram: arquivo de sincronização ilegível, ele será regravado.', e);
          data = emptySyncData();
        }
      }
      copies.push({ ...f, data });
      apply(data);
    }

    const keep = copies.sort((a, b) => b.msgId - a.msgId)[0];
    const now = snapshotOf(useApp.getState());
    if (!keep || !sameSyncData(now, keep.data, { stats: false })) {
      const data = { ...now, savedAt: Date.now() };
      const saved = await tg.uploadSyncFile(JSON.stringify(data), keep?.msgId);
      remote = { ...saved, data };
    } else {
      remote = keep;
    }

    const extras = copies.map((c) => c.msgId).filter((id) => id !== remote!.msgId);
    if (extras.length) await tg.deleteSyncFiles(extras).catch(() => {});

    const lastAt = Date.now();
    writeMeta({ msgId: remote.msgId, lastAt });
    useSyncStatus.setState({ state: 'ok', lastAt });
  } catch (e) {
    const error = e instanceof SyncSchemaError ? e.message : (await telegram()).friendlyError(e);
    useSyncStatus.setState({ state: 'error', error });
    // Avisa uma vez; enquanto continuar falhando, o aviso fica só em Configurações.
    if (previous !== 'error')
      notifications.show({ color: 'red', title: 'Não deu para sincronizar o progresso', message: error });
  }
}

let running: Promise<void> | null = null;
let again = false;

/** Sincroniza agora. Se já houver uma em andamento, roda outra logo depois dela. */
export function syncNow(): Promise<void> {
  cancelScheduled();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await runOnce();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

// ---------- quando sincronizar ----------

let timer: ReturnType<typeof setTimeout> | undefined;
let dueAt = Infinity;

function cancelScheduled() {
  clearTimeout(timer);
  timer = undefined;
  dueAt = Infinity;
}

/** Agenda uma sincronização para daqui a `ms`, sem adiar uma que já esteja marcada para antes. */
function schedule(ms: number) {
  const at = Date.now() + ms;
  if (at >= dueAt) return;
  clearTimeout(timer);
  dueAt = at;
  timer = setTimeout(syncNow, ms);
}

function onChange(s: State, prev: State) {
  if (applying) return;
  if (s.sync && (!prev.sync || s.session !== prev.session)) {
    // Ligou agora ou entrou de novo no Telegram: começa do zero com a conta atual.
    remote = null;
    if (!prev.sync || !s.session) {
      writeMeta({});
      useSyncStatus.setState({ state: 'idle', lastAt: undefined, error: undefined });
    }
    if (s.session) syncNow();
    return;
  }
  if (!s.sync || !s.session) return;
  if (s.courses !== prev.courses || s.removed !== prev.removed) return schedule(URGENT_MS);
  if (s.progress === prev.progress) return;
  const ids = new Set([...Object.keys(s.progress), ...Object.keys(prev.progress)]);
  const doneChanged = [...ids].some((id) => s.progress[id]?.done !== prev.progress[id]?.done);
  schedule(doneChanged ? URGENT_MS : LAZY_MS);
}

let started = false;

/** Liga os gatilhos da sincronização. Chamado uma vez, ao abrir o app. */
export function startSync() {
  if (started) return;
  started = true;
  useApp.subscribe(onChange);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      // Saindo da aba (ou fechando): leva o que ainda não foi.
      if (timer) syncNow();
    } else if (Date.now() - (useSyncStatus.getState().lastAt ?? 0) > STALE_MS) {
      syncNow();
    }
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') syncNow();
  }, POLL_MS);
  // Espera a primeira tela abrir antes de carregar o GramJS.
  setTimeout(syncNow, 2_000);
}
