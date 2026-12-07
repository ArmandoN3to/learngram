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
}

export interface Progress {
  done: Record<string, true>;
  pos: Record<string, number>;
  last?: number;
  lastAt?: number;
}

export interface Me {
  name: string;
  username?: string;
  phone?: string;
}

interface State {
  /** nome que a pessoa informou na configuração inicial */
  nome?: string;
  apiId?: number;
  apiHash?: string;
  session?: string;
  me?: Me;
  courses: Course[];
  progress: Record<string, Progress>;
  speed: number;
  autoplay: boolean;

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
        set((s) => ({ courses: s.courses.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
      removeCourse: (id) =>
        set((s) => {
          const progress = { ...s.progress };
          delete progress[id];
          return { courses: s.courses.filter((c) => c.id !== id), progress };
        }),
      setDone: (courseId, msgId, done) =>
        set((s) => {
          const p = s.progress[courseId] ?? emptyProgress();
          const d = { ...p.done };
          if (done) d[msgId] = true;
          else delete d[msgId];
          return { progress: { ...s.progress, [courseId]: { ...p, done: d } } };
        }),
      setPos: (courseId, msgId, secs) =>
        set((s) => {
          const p = s.progress[courseId] ?? emptyProgress();
          return { progress: { ...s.progress, [courseId]: { ...p, pos: { ...p.pos, [msgId]: secs } } } };
        }),
      setLast: (courseId, msgId) =>
        set((s) => {
          const p = s.progress[courseId] ?? emptyProgress();
          return { progress: { ...s.progress, [courseId]: { ...p, last: msgId, lastAt: Date.now() } } };
        }),
      setSpeed: (speed) => set({ speed }),
      setAutoplay: (autoplay) => set({ autoplay }),
      resetAll: () =>
        set({
          nome: undefined,
          apiId: undefined,
          apiHash: undefined,
          session: undefined,
          me: undefined,
          courses: [],
          progress: {},
        }),
    }),
    { name: STORAGE_KEY, version: 1 },
  ),
);

export const useProgress = (courseId: string) => useApp((s) => s.progress[courseId]) ?? EMPTY;
const EMPTY: Progress = { done: {}, pos: {} };
