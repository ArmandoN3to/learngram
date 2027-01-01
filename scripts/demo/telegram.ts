/**
 * Modo demonstração: substitui src/lib/telegram.ts por dados inventados, para ver
 * (e fotografar) o Learngram sem conta do Telegram. Usado só por `npm run demo`.
 * Nada aqui conversa com a rede: todos os cursos, aulas e arquivos são fictícios.
 */
import videoUrl from './aula.mp4?url';
import aula7Url from './aula-7.mp4?url';
import type { Course } from '../../src/store';

export class NotConnectedError extends Error {}

export const getClient = (): Promise<never> => Promise.reject(new Error('Modo demonstração: sem Telegram.'));
export const friendlyError = (e: unknown) => (e instanceof Error ? e.message : String(e));

export class LoginFlow {
  constructor(_apiId: number, _apiHash: string) {}
  async sendCode(_phone: string): Promise<{ viaApp: boolean; length: number }> {
    throw new Error('Modo demonstração: o login está desligado.');
  }
  async submitCode(_code: string): Promise<'ok' | 'password'> {
    throw new Error('Modo demonstração: o login está desligado.');
  }
  async passwordHint(): Promise<string | undefined> {
    return undefined;
  }
  async submitPassword(_pw: string): Promise<void> {
    throw new Error('Modo demonstração: o login está desligado.');
  }
  async cancel() {}
}

export async function testCredentials(_apiId: number, _apiHash: string) {}
export async function logout(): Promise<boolean> {
  localStorage.removeItem('learngram');
  location.reload();
  return true;
}

// ---------- canais ----------

export interface ChannelInfo {
  id: string;
  accessHash?: string;
  kind: 'channel' | 'chat';
  title: string;
  username?: string;
  noforwards: boolean;
  broadcast: boolean;
  members?: number;
}

export const DEMO_CHANNELS: ChannelInfo[] = [
  {
    id: '1001',
    kind: 'channel',
    title: 'Python do Zero ao Avançado',
    noforwards: false,
    broadcast: true,
    members: 18420,
  },
  {
    id: '1002',
    kind: 'channel',
    title: 'Design de Interfaces na Prática',
    noforwards: false,
    broadcast: true,
    members: 6310,
  },
  { id: '1003', kind: 'channel', title: 'Inglês para Programadores', noforwards: true, broadcast: true, members: 9875 },
  { id: '1004', kind: 'channel', title: 'Excel Essencial', noforwards: false, broadcast: true, members: 4122 },
  {
    id: '1005',
    kind: 'chat',
    title: 'Turma de Estudos — Algoritmos',
    noforwards: false,
    broadcast: false,
    members: 86,
  },
];

export async function listChannels(): Promise<ChannelInfo[]> {
  return DEMO_CHANNELS;
}

export const looksLikeLink = (s: string) => /t\.me\/|telegram\.me\/|^@\w{4,}/i.test(s.trim());

export async function resolveLink(_input: string, _known: ChannelInfo[]): Promise<ChannelInfo> {
  throw new Error('No modo demonstração, escolha um canal da lista.');
}

export function peerOf(course: Pick<Course, 'id' | 'kind' | 'accessHash'>) {
  return course;
}

const AVATARS: Record<string, [string, string, string]> = {
  '1001': ['#306998', '#FFD43B', 'Py'],
  '1002': ['#E4572E', '#FFF1EA', 'DI'],
  '1003': ['#2A9D8F', '#E9FBF8', 'EN'],
  '1004': ['#1D6F42', '#E8F6EE', 'XL'],
  '1005': ['#6D5BD0', '#F0EDFF', 'AL'],
};

export async function fetchAvatar(course: Course): Promise<string | null> {
  const [bg, fg, txt] = AVATARS[course.id] ?? ['#1F3B57', '#F2F6F9', course.title.slice(0, 2)];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/><text x="50" y="50" dy=".35em" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-weight="700" font-size="40" fill="${fg}">${txt}</text></svg>`;
  return 'data:image/svg+xml;base64,' + btoa(svg);
}

// ---------- mensagens → itens do curso ----------

export type ItemKind = 'video' | 'audio' | 'file' | 'text';

export interface Item {
  id: number;
  date: number;
  kind: ItemKind;
  text: string;
  fileName?: string;
  size?: number;
  mime?: string;
  duration?: number;
}

type Row = ['m', string] | ['v', string, string, string?] | ['f', string, number];

const COURSES: Record<string, Row[]> = {
  '1001': [
    ['m', 'MÓDULO 1 — PRIMEIROS PASSOS'],
    ['v', 'Aula 1 - Boas-vindas e como estudar', '6:12'],
    ['v', 'Aula 2 - Instalando o Python e o VS Code', '11:48'],
    ['f', 'guia-de-instalacao.pdf', 1.8],
    ['v', 'Aula 3 - Variáveis e tipos', '14:05'],
    ['v', 'Aula 4 - Entrada e saída', '9:37'],
    ['f', 'exercicios-modulo-1.pdf', 0.6],
    ['m', 'MÓDULO 2 — ESTRUTURAS DE DADOS'],
    ['v', 'Aula 5 - Condicionais', '12:20'],
    [
      'v',
      'Aula 6 - Listas e tuplas',
      '14:32',
      'Nesta aula você vai ver quando usar uma lista e quando usar uma tupla, como fatiar sequências e por que a tupla não pode ser alterada.\n\nOs exercícios e o código da aula estão logo abaixo.',
    ],
    ['f', 'codigo-listas-e-tuplas.zip', 0.2],
    ['f', 'slides-aula-6.pdf', 3.4],
    ['v', 'Aula 7 - Dicionários', '16:10'],
    ['v', 'Aula 8 - Conjuntos', '8:44'],
    ['f', 'exercicios-modulo-2.pdf', 0.7],
    ['m', 'MÓDULO 3 — FUNÇÕES'],
    ['v', 'Aula 9 - Criando funções', '15:02'],
    ['v', 'Aula 10 - Parâmetros e retorno', '13:30'],
    ['v', 'Aula 11 - Escopo e boas práticas', '10:15'],
    ['v', 'Aula 12 - Projeto final: agenda de contatos', '24:51'],
    ['f', 'projeto-final.pdf', 1.1],
  ],
  '1002': [
    ['m', 'MÓDULO 1 — FUNDAMENTOS'],
    ['v', 'Aula 1 - O que faz uma interface ser boa', '9:20'],
    ['v', 'Aula 2 - Hierarquia visual', '13:41'],
    ['v', 'Aula 3 - Cores e contraste', '15:08'],
    ['f', 'paletas-de-exemplo.fig', 4.2],
    ['m', 'MÓDULO 2 — NA PRÁTICA'],
    ['v', 'Aula 4 - Tipografia para telas', '11:55'],
    ['v', 'Aula 5 - Grids e espaçamento', '12:30'],
    ['v', 'Aula 6 - Redesenhando um app de banco', '27:14'],
    ['f', 'arquivo-do-projeto.fig', 8.9],
  ],
  '1003': [
    ['v', 'Aula 1 - Lendo documentação em inglês', '10:02'],
    ['v', 'Aula 2 - Vocabulário de código', '12:44'],
    ['f', 'lista-de-vocabulario.pdf', 0.4],
    ['v', 'Aula 3 - Escrevendo boas mensagens de commit', '8:58'],
    ['v', 'Aula 4 - Reuniões e daily em inglês', '14:20'],
    ['v', 'Aula 5 - Entrevista técnica', '18:37'],
  ],
};

const toSecs = (t: string) => t.split(':').reduce((a, b) => a * 60 + Number(b), 0);
const MIME: Record<string, string> = { pdf: 'application/pdf', zip: 'application/zip' };

function itemsOf(courseId: string): Item[] {
  const rows = COURSES[courseId] ?? COURSES['1001'];
  const start = Date.UTC(2026, 7, 3, 12) / 1000;
  return rows.map((r, i) => {
    const id = i + 1;
    const date = start + i * 86400;
    if (r[0] === 'm') return { id, date, kind: 'text', text: r[1] };
    if (r[0] === 'f') {
      const ext = r[1].split('.').pop()!;
      return {
        id,
        date,
        kind: 'file',
        text: '',
        fileName: r[1],
        size: Math.round(r[2] * 1024 * 1024),
        mime: MIME[ext] ?? 'application/octet-stream',
      };
    }
    const n = String(rows.slice(0, i + 1).filter((x) => x[0] === 'v').length).padStart(2, '0');
    return {
      id,
      date,
      kind: 'video',
      text: r[3] ? `${r[1]}\n\n${r[3]}` : r[1],
      fileName: `aula${n}.mp4`,
      size: Math.round(toSecs(r[2]) * 160_000),
      mime: 'video/mp4',
      duration: toSecs(r[2]),
    };
  });
}

export async function fetchItems(
  course: Course,
  minId: number,
  onProgress: (done: number, total: number) => void,
): Promise<Item[]> {
  const all = itemsOf(course.id);
  onProgress(all.length, all.length);
  return all.filter((i) => i.id > minId);
}

export const mediaKey = (courseId: string, msgId: number) => `${courseId}_${msgId}`;

// As aulas da demonstração tocam um slide fixo: a Aula 7 de Python tem o seu, as outras usam o da Aula 6.
const VIDEOS: Record<string, string> = { '1001_13': aula7Url };
const videos = new Map<string, Promise<Uint8Array>>();

export async function readRange(key: string, start: number, end?: number) {
  const url = VIDEOS[key] ?? videoUrl;
  if (!videos.has(url))
    videos.set(
      url,
      fetch(url)
        .then((r) => r.arrayBuffer())
        .then((b) => new Uint8Array(b)),
    );
  const all = await videos.get(url)!;
  const total = all.length;
  const last = Math.min(end ?? start + 1024 * 1024 - 1, total - 1);
  return { bytes: all.slice(start, last + 1), total, mime: 'video/mp4' };
}

// ---------- sincronização ----------

/**
 * No modo demonstração, as "Mensagens Salvas" ficam no localStorage. Para simular outro
 * aparelho, edite a chave `learngram-demo-salvas` no DevTools e clique em "Sincronizar agora".
 */
export const SYNC_FILE = 'learngram-progresso.json';
const SALVAS = 'learngram-demo-salvas';

export interface SyncFile {
  msgId: number;
  version: string;
}

export class SyncConflictError extends Error {}

interface Salva extends SyncFile {
  json: string;
}

const salva = (): Salva | null => {
  const s = JSON.parse(localStorage.getItem(SALVAS) ?? 'null') as Salva | null;
  // Editado à mão no DevTools com outra versão (ou um número): vale como versão nova.
  return s && { ...s, version: String(s.version) };
};

export async function listSyncFiles(_knownId?: number, _search = true): Promise<SyncFile[]> {
  await new Promise((r) => setTimeout(r, 400));
  const s = salva();
  return s ? [{ msgId: s.msgId, version: s.version }] : [];
}

export async function downloadSyncFile(_msgId: number): Promise<string> {
  const s = salva();
  if (!s) throw new Error('O arquivo de sincronização foi apagado das Mensagens Salvas.');
  return s.json;
}

export async function uploadSyncFile(json: string, msgId?: number, expected?: string): Promise<SyncFile> {
  await new Promise((r) => setTimeout(r, 400));
  const atual = salva();
  if (msgId && expected !== undefined && atual && atual.version !== expected)
    throw new SyncConflictError('Outro aparelho gravou o progresso ao mesmo tempo.');
  const s: Salva = { msgId: msgId ?? 1, version: `${Date.now()}-${Math.random().toString(36).slice(2)}`, json };
  localStorage.setItem(SALVAS, JSON.stringify(s));
  return { msgId: s.msgId, version: s.version };
}

export async function deleteSyncFiles(_ids: number[]) {}
