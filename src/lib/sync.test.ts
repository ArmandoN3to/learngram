import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// localStorage em memória: o teste roda no Node, sem navegador.
vi.hoisted(() => {
  const data = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size;
    },
  } as Storage;
});

/** As Mensagens Salvas de mentira: um arquivo só, com versão nova a cada gravação. */
const tg = vi.hoisted(() => {
  class SyncConflictError extends Error {}
  const box = {
    file: null as null | { msgId: number; version: string; json: string },
    n: 0,
    uploads: 0,
    /** roda logo antes de gravar: simula outro aparelho gravando ao mesmo tempo */
    beforeUpload: null as null | (() => void),
  };
  return {
    box,
    SyncConflictError,
    listSyncFiles: async () => (box.file ? [{ msgId: box.file.msgId, version: box.file.version }] : []),
    downloadSyncFile: async () => box.file!.json,
    uploadSyncFile: async (json: string, msgId?: number, expected?: string) => {
      const before = box.beforeUpload;
      box.beforeUpload = null;
      before?.();
      if (msgId && expected !== undefined && box.file && box.file.version !== expected)
        throw new SyncConflictError('conflito');
      box.file = { msgId: msgId ?? 1, version: `v${++box.n}`, json };
      box.uploads++;
      return { msgId: box.file.msgId, version: box.file.version };
    },
    deleteSyncFiles: async () => {},
    friendlyError: (e: unknown) => (e instanceof Error ? e.message : String(e)),
  };
});

vi.mock('./telegram', () => tg);
vi.mock('./useCourse', () => ({ forgetCourseCache: async () => {} }));
vi.mock('@mantine/notifications', () => ({ notifications: { show: vi.fn() } }));

import { notifications } from '@mantine/notifications';
import { useApp, type Course, type Progress } from '../store';
import { delayFor, detectSync, syncNow, useSyncStatus } from './sync';

const course: Course = {
  id: '100',
  kind: 'channel',
  title: 'Curso',
  addedAt: 1_000,
  order: 'postagem',
  nameSource: 'legenda',
  sections: true,
};

/** Progresso com as aulas concluídas e quando cada uma foi marcada. */
const done = (marks: Record<number, number>): Progress => ({
  done: Object.fromEntries(Object.keys(marks).map((id) => [id, true as const])),
  doneAt: Object.fromEntries(Object.entries(marks).map(([id, at]) => [id, at])),
  pos: {},
});

/** O arquivo como outro aparelho gravaria. */
const fileFrom = (progress: Progress) =>
  JSON.stringify({
    app: 'learngram',
    schema: 1,
    savedAt: 1,
    courses: [course],
    removed: {},
    progress: { [course.id]: progress },
  });

const doneInFile = () => Object.keys(JSON.parse(tg.box.file!.json).progress[course.id].done).map(Number);
const doneHere = () => Object.keys(useApp.getState().progress[course.id]?.done ?? {}).map(Number);

/** Deixa terminar a sincronização disparada por um timer (setImmediate do Node não é falsificado). */
const nextTurn = () =>
  new Promise<void>((r) => (globalThis as unknown as { setImmediate: (f: () => void) => void }).setImmediate(r));
const settle = async () => {
  for (let i = 0; i < 50; i++) await nextTurn();
};

let session = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  tg.box.file = null;
  tg.box.beforeUpload = null;
  vi.mocked(notifications.show).mockClear();
  // Sessão nova a cada teste: a sincronização esquece o que viu no teste anterior.
  useApp.setState({ session: `sessao-${++session}`, sync: true, courses: [], removed: {}, progress: {} });
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('sincronização com o Telegram', () => {
  it('não apaga o que outro aparelho gravou no mesmo instante', async () => {
    tg.box.file = { msgId: 7, version: 'v-outro', json: fileFrom(done({ 1: 10 })) };
    useApp.setState({ courses: [course], progress: { [course.id]: done({ 2: 20 }) } });
    await syncNow();
    expect(doneInFile().sort()).toEqual([1, 2]);

    // Este aparelho conclui a aula 3; o outro grava a aula 4 entre a leitura e a gravação daqui.
    useApp.setState({ progress: { [course.id]: done({ 1: 10, 2: 20, 3: 30 }) } });
    tg.box.beforeUpload = () => {
      tg.box.file = { msgId: 7, version: 'v-outro-2', json: fileFrom(done({ 1: 10, 2: 20, 4: 40 })) };
    };
    await syncNow();

    expect(doneInFile().sort()).toEqual([1, 2, 3, 4]);
    expect(doneHere().sort()).toEqual([1, 2, 3, 4]);
    expect(useSyncStatus.getState().state).toBe('ok');
  });

  it('confere de novo depois de gravar e recupera o que outro aparelho apagou', async () => {
    useApp.setState({ courses: [course], progress: { [course.id]: done({ 1: 10 }) } });
    await syncNow();
    expect(doneInFile()).toEqual([1]);

    // O outro aparelho gravou por cima sem ver a aula 1 (gravação no mesmo instante).
    tg.box.file = { msgId: tg.box.file!.msgId, version: 'v-por-cima', json: fileFrom(done({ 5: 50 })) };
    await vi.advanceTimersByTimeAsync(15_000);
    await settle();

    expect(doneInFile().sort()).toEqual([1, 5]);
    expect(doneHere().sort()).toEqual([1, 5]);
  });

  it('não grava de novo quando nada mudou', async () => {
    useApp.setState({ courses: [course], progress: { [course.id]: done({ 1: 10 }) } });
    await syncNow();
    const uploads = tg.box.uploads;
    await syncNow();
    expect(tg.box.uploads).toBe(uploads);
  });
});

describe('aparelho novo', () => {
  it('liga a sincronização sozinho quando outro aparelho já guarda o progresso', async () => {
    tg.box.file = { msgId: 9, version: 'v-outro', json: fileFrom(done({ 1: 10, 2: 20 })) };
    useApp.setState({ sync: undefined });

    await detectSync(true);
    expect(useApp.getState().sync).toBe(true);
    expect(notifications.show).toHaveBeenCalledOnce();

    await syncNow();
    expect(useApp.getState().courses.map((c) => c.id)).toEqual([course.id]);
    expect(doneHere().sort()).toEqual([1, 2]);
  });

  it('não liga sem arquivo de outro aparelho', async () => {
    useApp.setState({ sync: undefined });
    await detectSync(true);
    expect(useApp.getState().sync).toBeUndefined();
    expect(notifications.show).not.toHaveBeenCalled();
  });

  it('respeita quem desligou a sincronização', async () => {
    tg.box.file = { msgId: 9, version: 'v-outro', json: fileFrom(done({ 1: 10 })) };
    useApp.setState({ sync: false });
    await detectSync(true);
    expect(useApp.getState().sync).toBe(false);
  });
});

describe('quando sincronizar', () => {
  const base = { courses: [course], removed: {}, progress: { [course.id]: done({ 1: 10 }) } };

  it('ignora o resumo do curso, que cada aparelho refaz', () => {
    const next = { ...base, courses: [{ ...course, stats: { lessons: 3, files: 1 } }] };
    expect(delayFor(next, base)).toBeUndefined();
  });

  it('sincroniza logo depois de concluir aula ou mexer nos cursos', () => {
    expect(delayFor({ ...base, progress: { [course.id]: done({ 1: 10, 2: 20 }) } }, base)).toBe(5_000);
    expect(delayFor({ ...base, courses: [] }, base)).toBe(5_000);
    expect(delayFor({ ...base, courses: [{ ...course, updatedAt: 2_000 }] }, base)).toBe(5_000);
  });

  it('espera mais quando só a posição do vídeo muda', () => {
    const p = base.progress[course.id];
    const next = { ...base, progress: { [course.id]: { ...p, pos: { 1: 42 }, posAt: { 1: 30 } } } };
    expect(delayFor(next, base)).toBe(120_000);
  });
});
