import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Ordem = 'postagem' | 'numeros';
export type FonteNome = 'legenda' | 'arquivo';

export interface Course {
  /** id do canal/grupo no Telegram (texto) */
  id: string;
  accessHash?: string;
  kind: 'channel' | 'chat';
  title: string;
  username?: string;
  /** "Restringir salvamento de conteúdo" ligado no canal */
  noforwards?: boolean;
  addedAt: number;
  order: Ordem;
  nameSource: FonteNome;
  sections: boolean;
  stats?: { lessons: number; files: number };
  /** quando a pessoa mudou a organização do curso (a sincronização fica com a mudança mais nova) */
  updatedAt?: number;
}

export interface Progress {
  done: Record<string, true>;
  pos: Record<string, number>;
  last?: number;
  lastAt?: number;
  /** quando cada aula foi marcada ou desmarcada como concluída */
  doneAt?: Record<string, number>;
  /** quando cada posição do vídeo foi salva */
  posAt?: Record<string, number>;
}

export interface Me {
  name: string;
  username?: string;
  phone?: string;
}

export interface State {
  /** nome que a pessoa informou na configuração inicial */
  nome?: string;
  apiId?: number;
  apiHash?: string;
  session?: string;
  me?: Me;
  courses: Course[];
  /** cursos removidos e quando, para a remoção chegar aos outros aparelhos */
  removed: Record<string, number>;
  progress: Record<string, Progress>;
  speed: number;
  autoplay: boolean;
  /**
   * Sincronizar cursos e progresso pelas Mensagens Salvas do Telegram. Sem valor, a pessoa ainda
   * não decidiu neste navegador: o app liga sozinho se outro aparelho já guardou o progresso lá.
   */
  sync?: boolean;

  setNome: (nome: string) => void;
  setCredentials: (apiId: number, apiHash: string) => void;
  setSession: (session: string | undefined, me?: Me) => void;
  addCourse: (c: Omit<Course, 'addedAt' | 'order' | 'nameSource' | 'sections'>) => void;
  updateCourse: (id: string, patch: Partial<Course>) => void;
  removeCourse: (id: string) => void;
  setDone: (courseId: string, msgId: number, done: boolean) => void;
  setPos: (courseId: string, msgId: number, secs: number) => void;
  setLast: (courseId: string, msgId: number) => void;
  setSpeed: (s: number) => void;
  setAutoplay: (a: boolean) => void;
  setSync: (on: boolean) => void;
  resetAll: () => void;
}

const emptyProgress = (): Progress => ({ done: {}, pos: {} });

/** Chave do estado salvo no localStorage. */
export const STORAGE_KEY = 'learngram';

// O projeto se chamava "trilha": traz os dados salvos com o nome antigo antes de ler o estado.
try {
  const antigo = localStorage.getItem('trilha');
  if (antigo !== null) {
    if (localStorage.getItem(STORAGE_KEY) === null) localStorage.setItem(STORAGE_KEY, antigo);
    localStorage.removeItem('trilha');
  }
} catch {
  /* sem localStorage: nada a migrar */
}

export const useApp = create<State>()(
  persist(
    (set) => ({
      courses: [],
      removed: {},
      progress: {},
      speed: 1,
      autoplay: true,

      setNome: (nome) => set({ nome: nome.trim() }),
      setCredentials: (apiId, apiHash) => set({ apiId, apiHash }),
      setSession: (session, me) => set({ session, me }),
      addCourse: (c) =>
        set((s) =>
          s.courses.some((x) => x.id === c.id)
            ? s
            : {
                courses: [
                  { ...c, addedAt: Date.now(), order: 'postagem', nameSource: 'legenda', sections: true },
                  ...s.courses,
                ],
              },
        ),
      updateCourse: (id, patch) =>
        set((s) => {
          // O resumo (stats) é calculado de novo em cada aparelho: não conta como mudança da pessoa.
          const stamp = Object.keys(patch).some((k) => k !== 'stats') ? { updatedAt: Date.now() } : {};
          return { courses: s.courses.map((c) => (c.id === id ? { ...c, ...patch, ...stamp } : c)) };
        }),
      removeCourse: (id) =>
        set((s) => {
          const progress = { ...s.progress };
          delete progress[id];
          return {
            courses: s.courses.filter((c) => c.id !== id),
            progress,
            removed: { ...s.removed, [id]: Date.now() },
          };
        }),
      setDone: (courseId, msgId, done) =>
        set((s) => {
          const p = s.progress[courseId] ?? emptyProgress();
          const d = { ...p.done };
          if (done) d[msgId] = true;
          else delete d[msgId];
          const doneAt = { ...p.doneAt, [msgId]: Date.now() };
          return { progress: { ...s.progress, [courseId]: { ...p, done: d, doneAt } } };
        }),
      setPos: (courseId, msgId, secs) =>
        set((s) => {
          const p = s.progress[courseId] ?? emptyProgress();
          const pos = { ...p.pos, [msgId]: secs };
          const posAt = { ...p.posAt, [msgId]: Date.now() };
          return { progress: { ...s.progress, [courseId]: { ...p, pos, posAt } } };
        }),
      setLast: (courseId, msgId) =>
        set((s) => {
          const p = s.progress[courseId] ?? emptyProgress();
          return { progress: { ...s.progress, [courseId]: { ...p, last: msgId, lastAt: Date.now() } } };
        }),
      setSpeed: (speed) => set({ speed }),
      setAutoplay: (autoplay) => set({ autoplay }),
      setSync: (sync) => set({ sync }),
      resetAll: () =>
        set({
          nome: undefined,
          apiId: undefined,
          apiHash: undefined,
          session: undefined,
          me: undefined,
          courses: [],
          removed: {},
          progress: {},
          sync: undefined,
        }),
    }),
    { name: STORAGE_KEY, version: 1 },
  ),
);

export const useProgress = (courseId: string) => useApp((s) => s.progress[courseId]) ?? EMPTY;
const EMPTY: Progress = { done: {}, pos: {} };
