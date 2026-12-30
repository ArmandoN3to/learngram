import { describe, expect, it } from 'vitest';
import type { Course, Progress } from '../store';
import {
  SYNC_SCHEMA,
  SyncSchemaError,
  emptySyncData,
  mergeProgress,
  mergeSyncData,
  parseSyncData,
  sameSyncData,
  snapshotOf,
  type SyncData,
} from './syncData';

const curso = (id: string, extra: Partial<Course> = {}): Course => ({
  id,
  kind: 'channel',
  title: `Curso ${id}`,
  addedAt: 100,
  order: 'postagem',
  nameSource: 'legenda',
  sections: true,
  ...extra,
});

const dados = (extra: Partial<SyncData> = {}): SyncData => snapshotOf({ ...emptySyncData(), ...extra });

const prog = (extra: Partial<Progress> = {}): Progress => ({ done: {}, pos: {}, ...extra });

/** Junta como cada aparelho faria (o daqui primeiro) e confere que os dois chegam ao mesmo resultado. */
function juntar(a: SyncData, b: SyncData) {
  const ab = mergeSyncData(a, b);
  const ba = mergeSyncData(b, a);
  expect(sameSyncData(ab, ba, { stats: false })).toBe(true);
  return ab;
}

describe('mergeSyncData: cursos', () => {
  it('junta os cursos dos dois aparelhos, o mais recente primeiro', () => {
    const r = juntar(
      dados({ courses: [curso('1', { addedAt: 100 })] }),
      dados({ courses: [curso('2', { addedAt: 200 })] }),
    );
    expect(r.courses.map((c) => c.id)).toEqual(['2', '1']);
  });

  it('fica com a organização mudada por último', () => {
    const a = dados({ courses: [curso('1', { order: 'numeros', updatedAt: 500 })] });
    const b = dados({ courses: [curso('1', { order: 'postagem', nameSource: 'arquivo', updatedAt: 300 })] });
    const r = juntar(a, b);
    expect(r.courses[0]).toMatchObject({ order: 'numeros', nameSource: 'legenda' });
  });

  it('a remoção num aparelho tira o curso e o progresso do outro', () => {
    const a = dados({ courses: [curso('1')], progress: { 1: prog({ done: { 5: true }, doneAt: { 5: 150 } }) } });
    const b = dados({ removed: { 1: 300 } });
    const r = juntar(a, b);
    expect(r.courses).toEqual([]);
    expect(r.progress).toEqual({});
    expect(r.removed).toEqual({ 1: 300 });
  });

  it('adicionar de novo depois de remover traz o curso, mas não o progresso antigo', () => {
    const antigo = dados({
      courses: [curso('1', { addedAt: 100 })],
      progress: { 1: prog({ done: { 5: true }, doneAt: { 5: 150 }, pos: { 6: 40 }, posAt: { 6: 160 } }) },
    });
    const novo = dados({
      courses: [curso('1', { addedAt: 400 })],
      removed: { 1: 300 },
      progress: { 1: prog({ done: { 7: true }, doneAt: { 7: 450 } }) },
    });
    const r = juntar(antigo, novo);
    expect(r.courses.map((c) => c.id)).toEqual(['1']);
    expect(r.progress[1].done).toEqual({ 7: true });
    expect(r.progress[1].pos).toEqual({});
  });

  it('progresso sem horário (de antes da sincronização) não sobrevive à remoção', () => {
    const a = dados({ courses: [curso('1', { addedAt: 100 })], progress: { 1: prog({ done: { 5: true } }) } });
    const b = dados({ courses: [curso('1', { addedAt: 400 })], removed: { 1: 300 } });
    expect(juntar(a, b).progress).toEqual({});
  });

  it('o resumo de aulas (stats) deste aparelho tem preferência, e o de fora completa o que falta', () => {
    const daqui = dados({ courses: [curso('1', { stats: { lessons: 12, files: 3 } }), curso('2')] });
    const de_fora = dados({
      courses: [curso('1', { stats: { lessons: 10, files: 3 } }), curso('2', { stats: { lessons: 4, files: 0 } })],
    });
    const r = mergeSyncData(daqui, de_fora);
    expect(r.courses.find((c) => c.id === '1')?.stats).toEqual({ lessons: 12, files: 3 });
    expect(r.courses.find((c) => c.id === '2')?.stats).toEqual({ lessons: 4, files: 0 });
  });
});

describe('mergeProgress', () => {
  it('soma as aulas concluídas em cada aparelho', () => {
    const r = mergeProgress(
      prog({ done: { 1: true }, doneAt: { 1: 100 } }),
      prog({ done: { 2: true }, doneAt: { 2: 200 } }),
    );
    expect(r?.done).toEqual({ 1: true, 2: true });
  });

  it('desmarcar depois vence marcar antes, e o contrário também', () => {
    const marcou = prog({ done: { 1: true }, doneAt: { 1: 100 } });
    const desmarcou = prog({ doneAt: { 1: 200 } });
    expect(mergeProgress(marcou, desmarcou)?.done).toEqual({});
    expect(mergeProgress(desmarcou, marcou)?.done).toEqual({});
    expect(mergeProgress(prog({ done: { 1: true }, doneAt: { 1: 300 } }), desmarcou)?.done).toEqual({ 1: true });
  });

  it('desmarcar com horário vence a marca antiga sem horário', () => {
    expect(mergeProgress(prog({ done: { 1: true } }), prog({ doneAt: { 1: 50 } }))).toMatchObject({ done: {} });
  });

  it('marcas antigas, sem horário, dos dois lados ficam todas', () => {
    expect(mergeProgress(prog({ done: { 1: true } }), prog({ done: { 2: true } }))?.done).toEqual({ 1: true, 2: true });
  });

  it('fica com a posição salva por último', () => {
    const r = mergeProgress(prog({ pos: { 1: 600 }, posAt: { 1: 100 } }), prog({ pos: { 1: 30 }, posAt: { 1: 200 } }));
    expect(r?.pos).toEqual({ 1: 30 });
  });

  it('posições sem horário ficam com a maior, nos dois sentidos', () => {
    expect(mergeProgress(prog({ pos: { 1: 30 } }), prog({ pos: { 1: 90 } }))?.pos).toEqual({ 1: 90 });
    expect(mergeProgress(prog({ pos: { 1: 90 } }), prog({ pos: { 1: 30 } }))?.pos).toEqual({ 1: 90 });
  });

  it('a última aula vista é a do aparelho usado por último', () => {
    const r = mergeProgress(prog({ last: 3, lastAt: 100 }), prog({ last: 8, lastAt: 200 }));
    expect(r).toMatchObject({ last: 8, lastAt: 200 });
  });

  it('progresso vazio vira undefined', () => {
    expect(mergeProgress(prog(), prog())).toBeUndefined();
    expect(mergeProgress(undefined, undefined)).toBeUndefined();
  });
});

describe('propriedades da junção', () => {
  const a = dados({
    courses: [curso('1', { addedAt: 100, updatedAt: 900 }), curso('2', { addedAt: 200 })],
    removed: { 3: 250 },
    progress: {
      1: prog({ done: { 10: true, 11: true }, doneAt: { 10: 300, 11: 310 }, pos: { 12: 40 }, posAt: { 12: 320 } }),
      2: prog({ done: { 20: true }, last: 20, lastAt: 330 }),
    },
  });
  const b = dados({
    courses: [curso('1', { addedAt: 150, order: 'numeros', updatedAt: 800 }), curso('3', { addedAt: 120 })],
    progress: {
      1: prog({ doneAt: { 11: 400 }, pos: { 12: 90 }, posAt: { 12: 310 }, last: 12, lastAt: 410 }),
      3: prog({ done: { 30: true }, doneAt: { 30: 200 } }),
    },
  });

  it('juntar de novo não muda nada', () => {
    const ab = mergeSyncData(a, b);
    expect(sameSyncData(mergeSyncData(ab, b), ab)).toBe(true);
    expect(sameSyncData(mergeSyncData(ab, a), ab)).toBe(true);
    expect(sameSyncData(mergeSyncData(ab, ab), ab)).toBe(true);
  });

  it('dá o mesmo resultado nos dois aparelhos', () => {
    const r = juntar(a, b);
    expect(r.courses.map((c) => c.id)).toEqual(['2', '1']);
    expect(r.courses[1]).toMatchObject({ addedAt: 150, updatedAt: 900, order: 'postagem' });
    expect(r.progress[1]).toMatchObject({ done: { 10: true }, pos: { 12: 40 }, last: 12 });
  });
});

describe('sameSyncData', () => {
  it('ignora a data de gravação', () => {
    expect(sameSyncData({ ...dados(), savedAt: 1 }, { ...dados(), savedAt: 2 })).toBe(true);
  });

  it('com stats: false, ignora o resumo dos cursos', () => {
    const x = dados({ courses: [curso('1', { stats: { lessons: 1, files: 0 } })] });
    const y = dados({ courses: [curso('1', { stats: { lessons: 2, files: 0 } })] });
    expect(sameSyncData(x, y)).toBe(false);
    expect(sameSyncData(x, y, { stats: false })).toBe(true);
  });
});

describe('parseSyncData', () => {
  it('volta igual depois de virar texto', () => {
    const d = dados({
      courses: [
        curso('1', { accessHash: '-123', username: 'canal_1', noforwards: false, stats: { lessons: 2, files: 1 } }),
      ],
      removed: { 9: 50 },
      progress: {
        1: prog({ done: { 2: true }, doneAt: { 2: 10 }, pos: { 3: 4 }, posAt: { 3: 5 }, last: 3, lastAt: 6 }),
      },
    });
    expect(sameSyncData(parseSyncData(JSON.parse(JSON.stringify(d))), d)).toBe(true);
  });

  it('recusa arquivos que não são do Learngram', () => {
    expect(() => parseSyncData({ app: 'outro', schema: 1 })).toThrow();
    expect(() => parseSyncData('texto')).toThrow();
  });

  it('recusa um formato mais novo que este', () => {
    expect(() => parseSyncData({ app: 'learngram', schema: SYNC_SCHEMA + 1 })).toThrow(SyncSchemaError);
  });

  it('descarta o que estiver fora do formato', () => {
    const d = parseSyncData({
      app: 'learngram',
      schema: SYNC_SCHEMA,
      courses: [
        curso('1', { username: 'javascript:alert(1)' }),
        { ...curso('x') },
        { id: '2', kind: 'user', title: 'x', addedAt: 1 },
        'lixo',
      ],
      removed: { abc: 1, 5: -3, 6: 7 },
      progress: {
        1: { done: { 2: true, 3: 'sim', ['__proto__']: true }, pos: { 4: 'x', 5: 10 } },
        abc: { done: {} },
      },
    });
    expect(d.courses.map((c) => c.id)).toEqual(['1']);
    expect(d.courses[0].username).toBeUndefined();
    expect(d.removed).toEqual({ 6: 7 });
    expect(d.progress).toEqual({ 1: { done: { 2: true }, pos: { 5: 10 } } });
    expect(Object.getPrototypeOf(d.progress[1].done)).toBe(Object.prototype);
  });
});
