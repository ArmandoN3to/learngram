/**
 * O que a sincronização leva de um aparelho para outro e como juntar duas versões.
 *
 * Cada mudança guarda quando aconteceu (doneAt, posAt, lastAt, updatedAt, removed) e a junção
 * fica com a mais nova. Juntar A com B dá o mesmo que juntar B com A, e juntar de novo não muda
 * nada. Assim dois aparelhos chegam ao mesmo resultado sem um servidor para desempatar.
 *
 * A chave (api_id/api_hash), a sessão e os dados da conta nunca entram aqui.
 */
import type { Course, Progress } from '../store';

/** Versão do formato do arquivo. Aumente quando mudar o formato de um jeito que versões antigas não entendam. */
export const SYNC_SCHEMA = 1;

export interface SyncData {
  app: 'learngram';
  schema: number;
  /** quando o arquivo foi gravado (só informativo) */
  savedAt: number;
  courses: Course[];
  /** id do curso → quando foi removido da biblioteca */
  removed: Record<string, number>;
  progress: Record<string, Progress>;
}

export const emptySyncData = (): SyncData => ({
  app: 'learngram',
  schema: SYNC_SCHEMA,
  savedAt: 0,
  courses: [],
  removed: {},
  progress: {},
});

/** O que deste aparelho vai para a sincronização, no mesmo formato do arquivo. */
export function snapshotOf(s: Pick<SyncData, 'courses' | 'removed' | 'progress'>): SyncData {
  return normalize({ ...emptySyncData(), courses: s.courses, removed: s.removed ?? {}, progress: s.progress });
}

// ---------- junção ----------

interface Mark {
  at: number;
  done: boolean;
}

interface Pos {
  at: number;
  secs: number;
}

const keysOf = (...objs: (object | undefined)[]) => new Set(objs.flatMap((o) => (o ? Object.keys(o) : [])));

function markOf(p: Progress | undefined, id: string): Mark | undefined {
  if (!p) return undefined;
  const at = p.doneAt?.[id];
  const done = p.done[id] === true;
  if (at === undefined && !done) return undefined;
  // Sem horário: marcada antes de existir a sincronização. Perde para qualquer mudança com horário.
  return { at: at ?? 0, done };
}

function newerMark(x?: Mark, y?: Mark) {
  if (!x || !y) return x ?? y;
  if (x.at !== y.at) return x.at > y.at ? x : y;
  return { at: x.at, done: x.done || y.done };
}

function posOf(p: Progress | undefined, id: string): Pos | undefined {
  const secs = p?.pos[id];
  if (!p || secs === undefined) return undefined;
  return { at: p.posAt?.[id] ?? 0, secs };
}

function newerPos(x?: Pos, y?: Pos) {
  if (!x || !y) return x ?? y;
  if (x.at !== y.at) return x.at > y.at ? x : y;
  return x.secs >= y.secs ? x : y;
}

/**
 * Junta o progresso de um curso. `removedAt` é quando o curso foi removido da biblioteca:
 * o que aconteceu antes disso não volta se a pessoa adicionar o curso de novo.
 */
export function mergeProgress(a?: Progress, b?: Progress, removedAt = 0): Progress | undefined {
  const alive = (at: number) => !removedAt || at > removedAt;
  const out: Progress = { done: {}, pos: {} };
  const doneAt: Record<string, number> = {};
  const posAt: Record<string, number> = {};

  for (const id of keysOf(a?.done, a?.doneAt, b?.done, b?.doneAt)) {
    const m = newerMark(markOf(a, id), markOf(b, id));
    if (!m || !alive(m.at)) continue;
    if (m.done) out.done[id] = true;
    // Guarda o horário também quando a aula foi desmarcada, para o "desmarcar" chegar aos outros aparelhos.
    if (m.at) doneAt[id] = m.at;
  }

  for (const id of keysOf(a?.pos, b?.pos)) {
    const p = newerPos(posOf(a, id), posOf(b, id));
    if (!p || !alive(p.at)) continue;
    out.pos[id] = p.secs;
    if (p.at) posAt[id] = p.at;
  }

  const last = [a, b]
    .filter((p): p is Progress => p?.last !== undefined)
    .sort((x, y) => (y.lastAt ?? 0) - (x.lastAt ?? 0) || y.last! - x.last!)[0];
  if (last && alive(last.lastAt ?? 0)) {
    out.last = last.last;
    if (last.lastAt !== undefined) out.lastAt = last.lastAt;
  }

  if (Object.keys(doneAt).length) out.doneAt = doneAt;
  if (Object.keys(posAt).length) out.posAt = posAt;
  const empty = !Object.keys(out.done).length && !out.doneAt && !Object.keys(out.pos).length && out.last === undefined;
  return empty ? undefined : out;
}

const stampOf = (c: Course) => Math.max(c.addedAt, c.updatedAt ?? 0);

function withoutStats(c: Course): Course {
  const rest = { ...c };
  delete rest.stats;
  return rest;
}

/** `a` é a versão deste aparelho: o resumo (stats) dela tem preferência, porque é refeito aqui. */
function mergeCourse(a?: Course, b?: Course): Course {
  if (!a || !b) return { ...(a ?? b)! };
  const sa = stampOf(a);
  const sb = stampOf(b);
  // Empate: escolhe pelo conteúdo, para os dois aparelhos escolherem a mesma versão.
  const win = sa !== sb ? (sa > sb ? a : b) : canonical(withoutStats(a)) >= canonical(withoutStats(b)) ? a : b;
  const out: Course = { ...withoutStats(win), addedAt: Math.max(a.addedAt, b.addedAt) };
  const stats = a.stats ?? b.stats;
  if (stats) out.stats = stats;
  return out;
}

/** Junta duas versões. Passe a deste aparelho em `local`. */
export function mergeSyncData(local: SyncData, remote: SyncData): SyncData {
  const removed: Record<string, number> = { ...local.removed };
  for (const [id, at] of Object.entries(remote.removed)) removed[id] = Math.max(removed[id] ?? 0, at);

  const mine = new Map(local.courses.map((c) => [c.id, c]));
  const theirs = new Map(remote.courses.map((c) => [c.id, c]));
  const courses: Course[] = [];
  const progress: Record<string, Progress> = {};

  for (const id of new Set([...mine.keys(), ...theirs.keys()])) {
    const course = mergeCourse(mine.get(id), theirs.get(id));
    const removedAt = removed[id] ?? 0;
    // Removido depois da última vez em que foi adicionado: fica de fora em todos os aparelhos.
    if (course.addedAt <= removedAt) continue;
    courses.push(course);
    const p = mergeProgress(local.progress[id], remote.progress[id], removedAt);
    if (p) progress[id] = p;
  }

  // Mesma ordem da biblioteca: o curso adicionado por último primeiro.
  courses.sort((x, y) => y.addedAt - x.addedAt || (x.id < y.id ? -1 : 1));
  return {
    app: 'learngram',
    schema: SYNC_SCHEMA,
    savedAt: Math.max(local.savedAt, remote.savedAt),
    courses,
    removed,
    progress,
  };
}

const normalize = (d: SyncData) => mergeSyncData(d, emptySyncData());

// ---------- comparação ----------

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]),
    );
  return v;
}

const canonical = (v: unknown) => JSON.stringify(sortKeys(v));

/**
 * As duas versões têm o mesmo conteúdo? Ignora a data de gravação e, com `stats: false`,
 * o resumo dos cursos (que cada aparelho calcula do seu jeito e não precisa ir e voltar).
 */
export function sameSyncData(x: SyncData, y: SyncData, { stats = true } = {}) {
  const pick = (d: SyncData) => ({
    courses: stats ? d.courses : d.courses.map(withoutStats),
    removed: d.removed,
    progress: d.progress,
  });
  return canonical(pick(x)) === canonical(pick(y));
}

// ---------- leitura do arquivo ----------

/** O arquivo veio de uma versão mais nova do Learngram: não dá para juntar sem perder dados. */
export class SyncSchemaError extends Error {}

const ID = /^\d{1,20}$/;
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);

function numMap(v: unknown) {
  const out: Record<string, number> = {};
  if (isRecord(v))
    for (const [k, x] of Object.entries(v)) {
      const n = num(x);
      if (ID.test(k) && n !== undefined) out[k] = n;
    }
  return out;
}

function trueMap(v: unknown) {
  const out: Record<string, true> = {};
  if (isRecord(v)) for (const [k, x] of Object.entries(v)) if (ID.test(k) && x === true) out[k] = true;
  return out;
}

function parseCourse(v: unknown): Course | null {
  if (!isRecord(v)) return null;
  const { id, kind, title, addedAt } = v;
  if (typeof id !== 'string' || !ID.test(id)) return null;
  if (kind !== 'channel' && kind !== 'chat') return null;
  if (typeof title !== 'string' || title.length > 1000 || num(addedAt) === undefined) return null;
  const c: Course = {
    id,
    kind,
    title,
    addedAt: addedAt as number,
    order: v.order === 'numeros' ? 'numeros' : 'postagem',
    nameSource: v.nameSource === 'arquivo' ? 'arquivo' : 'legenda',
    sections: v.sections !== false,
  };
  if (typeof v.accessHash === 'string' && /^-?\d{1,20}$/.test(v.accessHash)) c.accessHash = v.accessHash;
  if (typeof v.username === 'string' && /^\w{1,64}$/.test(v.username)) c.username = v.username;
  if (typeof v.noforwards === 'boolean') c.noforwards = v.noforwards;
  const updatedAt = num(v.updatedAt);
  if (updatedAt !== undefined) c.updatedAt = updatedAt;
  if (isRecord(v.stats)) {
    const lessons = num(v.stats.lessons);
    const files = num(v.stats.files);
    if (lessons !== undefined && files !== undefined) c.stats = { lessons, files };
  }
  return c;
}

function parseProgress(v: unknown): Progress | null {
  if (!isRecord(v)) return null;
  const p: Progress = { done: trueMap(v.done), pos: numMap(v.pos) };
  const doneAt = numMap(v.doneAt);
  const posAt = numMap(v.posAt);
  if (Object.keys(doneAt).length) p.doneAt = doneAt;
  if (Object.keys(posAt).length) p.posAt = posAt;
  const last = num(v.last);
  const lastAt = num(v.lastAt);
  if (last !== undefined && Number.isInteger(last)) p.last = last;
  if (lastAt !== undefined) p.lastAt = lastAt;
  return p;
}

/**
 * Lê o arquivo baixado do Telegram. Descarta o que estiver fora do formato (o arquivo fica
 * na conta da pessoa, mas pode ter sido editado à mão) e recusa versões mais novas do formato.
 */
export function parseSyncData(raw: unknown): SyncData {
  if (!isRecord(raw) || raw.app !== 'learngram' || typeof raw.schema !== 'number')
    throw new Error('O arquivo de sincronização nas Mensagens Salvas não é do Learngram.');
  if (raw.schema > SYNC_SCHEMA)
    throw new SyncSchemaError(
      'O progresso salvo no Telegram veio de uma versão mais nova do Learngram. Atualize este aparelho para voltar a sincronizar.',
    );

  const data = emptySyncData();
  data.savedAt = num(raw.savedAt) ?? 0;
  data.removed = numMap(raw.removed);
  const byId = new Map<string, Course>();
  for (const c of Array.isArray(raw.courses) ? raw.courses.map(parseCourse) : [])
    if (c) byId.set(c.id, byId.has(c.id) ? mergeCourse(byId.get(c.id), c) : c);
  data.courses = [...byId.values()];
  if (isRecord(raw.progress))
    for (const [id, v] of Object.entries(raw.progress)) {
      const p = ID.test(id) ? parseProgress(v) : null;
      if (p) data.progress[id] = p;
    }
  return normalize(data);
}
