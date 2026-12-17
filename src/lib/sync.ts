/**
 * Sincronização entre aparelhos sem servidor: os cursos e o progresso vão para um arquivo nas
 * Mensagens Salvas da própria conta do Telegram (ver `uploadSyncFile` em telegram.ts).
 *
 * Cada sincronização baixa o arquivo, junta com o que está neste aparelho (syncData.ts), aplica
 * o resultado aqui e grava de volta se algo mudou. Ela roda ao abrir o app, ao voltar para a aba
 * ou para a janela, a cada 2 minutos com o app aberto, alguns segundos depois de uma mudança
 * importante (concluir aula, adicionar ou remover curso) e de tempos em tempos enquanto a aula
 * toca, para levar a posição do vídeo.
 *
 * Num navegador onde a pessoa ainda não ligou nem desligou a opção, o app procura o arquivo ao
 * abrir e ao entrar no Telegram: se outro aparelho já guarda o progresso lá, liga sozinho.
 *
 * Com o Learngram aberto em várias abas, só a que está com a vez (tabLock.ts) sincroniza. Quando
 * outra aba assume, ela busca o progresso logo de cara.
 */
import { create } from 'zustand';
import { notifications } from '@mantine/notifications';
import { useApp, type State } from '../store';
import { tabCanConnect, useTab } from './tabLock';
import { tookOver } from './tabLockState';
import {
  SyncSchemaError,
  emptySyncData,
  mergeSyncData,
  parseSyncData,
  sameSyncData,
  snapshotOf,
  type SyncData,
} from './syncData';

/** O GramJS é pesado: só carrega quando precisa. */
const telegram = () => import('./telegram');
type Telegram = Awaited<ReturnType<typeof telegram>>;

/** Espera depois de concluir uma aula ou mexer nos cursos. */
const URGENT_MS = 5_000;
/** Espera depois de só a posição do vídeo mudar (ela muda a cada 4 segundos enquanto a aula toca). */
const LAZY_MS = 120_000;
/** Depois de gravar, confere se outro aparelho não gravou por cima no mesmo instante. */
const VERIFY_MS = 15_000;
/** Ao voltar para a aba, busca o progresso dos outros aparelhos se a última vez foi há mais que isto. */
const STALE_MS = 15_000;
/**
 * Com a aba aberta, confere os outros aparelhos a cada... Sem mudança, é um pedido só (a versão
 * da mensagem); o arquivo só é baixado quando outro aparelho gravou.
 */
const POLL_MS = 2 * 60_000;
/** Com a opção ainda sem decisão, procura o arquivo de outro aparelho no máximo a cada... */
const DETECT_MS = 30 * 60_000;
/** Tentativas seguidas quando outro aparelho grava ao mesmo tempo que este. */
const CONFLICT_TRIES = 3;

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
let remote: { msgId: number; version: string; data: SyncData } | null = null;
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

/** Lê o arquivo, junta com este aparelho e grava de volta se precisar. Diz se gravou. */
async function exchange(tg: Telegram): Promise<boolean> {
  // A primeira vez desde que o app abriu procura todas as cópias, para achar uma criada por
  // outro aparelho ao mesmo tempo. Depois basta conferir a mensagem conhecida.
  const files = await tg.listSyncFiles(readMeta().msgId, !remote);

  // Lê todas as cópias (normalmente uma só) e junta com o que há aqui.
  const copies: { msgId: number; version: string; data: SyncData }[] = [];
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
  let wrote = false;
  if (!keep || !sameSyncData(now, keep.data, { stats: false })) {
    const data = { ...now, savedAt: Date.now() };
    // Passa a versão lida: se outro aparelho gravou depois dela, a gravação é recusada.
    const saved = await tg.uploadSyncFile(JSON.stringify(data), keep?.msgId, keep?.version);
    remote = { ...saved, data };
    wrote = true;
  } else {
    remote = keep;
  }

  const extras = copies.map((c) => c.msgId).filter((id) => id !== remote!.msgId);
  if (extras.length) await tg.deleteSyncFiles(extras).catch(() => {});
  return wrote;
}

async function runOnce() {
  const { sync, session } = useApp.getState();
  // Outra aba está com a vez: ela é que sincroniza.
  if (!sync || !session || !tabCanConnect()) return;
  const before = useSyncStatus.getState();
  const previous = before.state;
  useSyncStatus.setState({ state: 'syncing', error: undefined });
  try {
    const tg = await telegram();
    for (let tries = 1; ; tries++) {
      try {
        // Gravou: confere daqui a pouco se outro aparelho não gravou por cima no mesmo instante.
        if (await exchange(tg)) schedule(VERIFY_MS);
        break;
      } catch (e) {
        // Outro aparelho gravou no meio: lê de novo, junta e tenta outra vez.
        if (!(e instanceof tg.SyncConflictError) || tries >= CONFLICT_TRIES) throw e;
      }
    }

    const lastAt = Date.now();
    writeMeta({ msgId: remote!.msgId, lastAt });
    useSyncStatus.setState({ state: 'ok', lastAt });
  } catch (e) {
    // Esta aba passou a vez no meio: não é falha, a outra aba continua de onde parou.
    if (!tabCanConnect()) {
      useSyncStatus.setState(before);
      return;
    }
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

// ---------- aparelho novo ----------

let detecting = false;
let detectedAt = 0;

/**
 * Neste navegador a pessoa ainda não ligou nem desligou a sincronização: se outro aparelho já
 * guarda o progresso nas Mensagens Salvas, liga sozinha e traz os cursos e as aulas. Sem `force`,
 * procura no máximo a cada DETECT_MS.
 */
export async function detectSync(force = false) {
  const { sync, session } = useApp.getState();
  if (sync !== undefined || !session || detecting || !tabCanConnect()) return;
  if (!force && Date.now() - detectedAt < DETECT_MS) return;
  detecting = true;
  detectedAt = Date.now();
  try {
    const tg = await telegram();
    const found = (await tg.listSyncFiles(undefined, true)).length > 0;
    const s = useApp.getState();
    // A pessoa pode ter decidido ou trocado de conta enquanto a busca rodava.
    if (!found || s.sync !== undefined || s.session !== session) return;
    s.setSync(true);
    notifications.show({
      color: 'teal',
      title: 'Progresso encontrado no Telegram',
      message:
        'Seus cursos e aulas de outro aparelho estão vindo para cá. Para não sincronizar este navegador, desligue em Configurações.',
    });
  } catch {
    /* sem conexão agora: procura de novo mais tarde */
  } finally {
    detecting = false;
  }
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

type Synced = Pick<State, 'courses' | 'removed' | 'progress'>;

/** O que identifica os cursos, sem o resumo (stats), que cada aparelho refaz por conta própria. */
const coursesKey = (s: Synced) => s.courses.map((c) => `${c.id}:${c.addedAt}:${c.updatedAt ?? 0}`).join();

/** Quanto esperar para sincronizar depois de uma mudança feita aqui; `undefined` se não precisa. */
export function delayFor(s: Synced, prev: Synced): number | undefined {
  if (s.removed !== prev.removed || (s.courses !== prev.courses && coursesKey(s) !== coursesKey(prev)))
    return URGENT_MS;
  if (s.progress === prev.progress) return undefined;
  const ids = new Set([...Object.keys(s.progress), ...Object.keys(prev.progress)]);
  const doneChanged = [...ids].some((id) => s.progress[id]?.done !== prev.progress[id]?.done);
  return doneChanged ? URGENT_MS : LAZY_MS;
}

function onChange(s: State, prev: State) {
  if (applying) return;
  if (s.sync === undefined) {
    // Acabou de entrar no Telegram: vê se outro aparelho já guarda o progresso.
    if (s.session && s.session !== prev.session) detectSync(true);
    return;
  }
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
  const ms = delayFor(s, prev);
  if (ms !== undefined) schedule(ms);
}

/** Busca o que os outros aparelhos gravaram (ou, sem decisão ainda, procura o arquivo deles). */
function pull(force = false) {
  return useApp.getState().sync === undefined ? detectSync(force) : syncNow();
}

let started = false;

/** Liga os gatilhos da sincronização. Chamado uma vez, ao abrir o app. */
export function startSync() {
  if (started) return;
  started = true;
  useApp.subscribe(onChange);
  // Esta aba assumiu (a outra fechou, ou a pessoa clicou em "Usar aqui"): traz o que a outra gravou.
  useTab.subscribe((s, prev) => {
    if (tookOver(prev, s)) pull(true);
  });
  // Voltou para o Learngram (outra aba, outra janela ou o celular desbloqueado): traz o que os
  // outros aparelhos gravaram nesse meio-tempo.
  const back = () => {
    if (Date.now() - (useSyncStatus.getState().lastAt ?? 0) > STALE_MS) pull();
  };
  document.addEventListener('visibilitychange', () => {
    // Saindo da aba (ou fechando): leva o que ainda não foi.
    if (document.visibilityState === 'hidden') {
      if (timer) syncNow();
    } else back();
  });
  window.addEventListener('focus', back);
  setInterval(() => {
    if (document.visibilityState === 'visible') pull();
  }, POLL_MS);
  // Espera a primeira tela abrir antes de carregar o GramJS.
  setTimeout(() => pull(true), 2_000);
}
