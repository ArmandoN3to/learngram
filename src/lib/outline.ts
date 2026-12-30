/**
 * Transforma a lista de mensagens do canal na "grade" do curso:
 * módulos (textos curtos), aulas numeradas (vídeo/áudio) e materiais (arquivos).
 */
import type { Course } from '../store';
import type { Item } from './telegram';

export interface Lesson {
  item: Item;
  n: number;
  title: string;
  /** arquivos postados logo depois desta aula, antes da próxima */
  files: FileEntry[];
  section?: string;
}

export type FileEntry = { type: 'file'; item: Item; title: string; lessonN?: number; section?: string };

export type Entry = { type: 'section'; id: number; title: string } | { type: 'lesson'; lesson: Lesson } | FileEntry;

export interface Outline {
  entries: Entry[];
  lessons: Lesson[];
  files: Extract<Entry, { type: 'file' }>[];
  hasSections: boolean;
}

const SECTION_RX =
  /\b(m[óo]dulo|se[çc][ãa]o|cap[íi]tulo|unidade|semana|parte|etapa|fase|bloco|n[íi]vel|trilha|aula\s*\d|(?:module|chapter|section|unit|week|part|secci[oó]n)\b|(?:lesson|lecci[oó]n)\s+\d+\b|m\d+\b|mod\.?\s*\d)/i;

function cleanLine(line: string) {
  return line
    .replace(/(?<![\p{L}\p{N}])#\S+/gu, ' ')
    .replace(/[*_`~|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function captionLine(text: string) {
  for (const line of (text || '').split(/\r?\n/)) {
    const s = cleanLine(line);
    if (s.replace(/[\p{P}\p{S}\s]/gu, '').length) return s;
  }
  return '';
}

export function fileBase(item: Item) {
  if (!item.fileName) return '';
  return item.fileName
    .replace(/\.[^.]{1,6}$/, '')
    .replace(/[_]+/g, ' ')
    .trim();
}

export function itemTitle(item: Item, source: Course['nameSource']) {
  const cap = captionLine(item.text);
  const file = fileBase(item);
  const pick = source === 'arquivo' ? file || cap : cap || file;
  if (pick) return pick.length > 140 ? pick.slice(0, 137) + '…' : pick;
  return item.kind === 'file' ? 'Arquivo sem nome' : 'Aula sem título';
}

function isSectionText(text: string) {
  const s = cleanLine(text.split(/\r?\n/)[0] ?? '');
  if (!s || s.length > 90 || /https?:\/\//i.test(text)) return false;
  const letters = s.replace(/[^\p{L}]/gu, '');
  const allCaps = letters.length >= 4 && letters === letters.toUpperCase();
  return SECTION_RX.test(s) || allCaps;
}

/** Números da legenda/nome do arquivo, para pôr "Aula 2" antes de "Aula 10". */
export function numericKey(item: Item): number[] | null {
  const src = `${item.text || ''} ${fileBase(item)}`;
  const nums = src.match(/\d+/g);
  return nums ? nums.slice(0, 4).map(Number) : null;
}

function cmpKeys(a: number[], b: number[]) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? -1) - (b[i] ?? -1);
    if (d) return d;
  }
  return 0;
}

export function buildOutline(items: Item[], course: Course): Outline {
  let media = items.filter((i) => i.kind !== 'text');
  const useSections = course.sections && course.order === 'postagem';

  if (course.order === 'numeros') {
    const withNum = media.filter((i) => numericKey(i));
    const without = media.filter((i) => !numericKey(i));
    withNum.sort((a, b) => cmpKeys(numericKey(a)!, numericKey(b)!) || a.id - b.id);
    media = [...withNum, ...without];
  }

  const seq: Item[] = useSections
    ? [...media, ...items.filter((i) => i.kind === 'text' && isSectionText(i.text))].sort((a, b) => a.id - b.id)
    : media;

  const entries: Entry[] = [];
  const lessons: Lesson[] = [];
  const files: Extract<Entry, { type: 'file' }>[] = [];
  let section: string | undefined;
  let current: Lesson | undefined;
  let hasSections = false;

  for (const it of seq) {
    if (it.kind === 'text') {
      section = cleanLine(it.text.split(/\r?\n/)[0]);
      hasSections = true;
      current = undefined;
      entries.push({ type: 'section', id: it.id, title: section });
    } else if (it.kind === 'video' || it.kind === 'audio') {
      current = { item: it, n: lessons.length + 1, title: itemTitle(it, course.nameSource), files: [], section };
      lessons.push(current);
      entries.push({ type: 'lesson', lesson: current });
    } else {
      const f: Extract<Entry, { type: 'file' }> = {
        type: 'file',
        item: it,
        title: itemTitle(it, 'arquivo'),
        lessonN: current?.n,
        section,
      };
      current?.files.push(f);
      files.push(f);
      entries.push(f);
    }
  }

  // Remove módulos vazios (ex.: avisos seguidos).
  const cleaned = entries.filter(
    (e, i) => e.type !== 'section' || (entries[i + 1] && entries[i + 1].type !== 'section'),
  );
  return { entries: cleaned, lessons, files, hasSections: hasSections && cleaned.some((e) => e.type === 'section') };
}

// ---------- formatação ----------

export function fmtDuration(s?: number) {
  if (!s && s !== 0) return '';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
}

export function fmtTotal(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return h ? `${h}h ${m}min` : `${m} min`;
}

export function fmtSize(n?: number) {
  if (!n) return '';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(i >= 2 ? 1 : 0).replace('.', ',')} ${u[i]}`;
}

export function fmtDate(unix: number) {
  return new Date(unix * 1000).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function extOf(item: Item) {
  const m = item.fileName?.match(/\.([^.]{1,6})$/);
  return (m?.[1] ?? item.mime?.split('/')[1] ?? '').toLowerCase();
}

export function canOpenInline(item: Item) {
  const mime = item.mime ?? '';
  return mime === 'application/pdf' || mime.startsWith('image/') || mime.startsWith('text/');
}
