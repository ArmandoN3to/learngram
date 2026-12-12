/**
 * Tudo o que conversa com o Telegram. Roda 100% no navegador (GramJS via WebSocket),
 * com a chave (api_id/api_hash) e a sessão da própria pessoa.
 */
import { Api, TelegramClient, errors, utils } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { LogLevel } from 'telegram/extensions/Logger';
import bigInt from 'big-integer';
import { Buffer } from 'buffer';
import { useApp, type Course, type Me } from '../store';

export class NotConnectedError extends Error {}

function build(apiId: number, apiHash: string, session = '') {
  const c = new TelegramClient(new StringSession(session), apiId, apiHash, {
    connectionRetries: 5,
    useWSS: true,
    deviceModel: 'Learngram',
    systemVersion: 'Navegador',
    appVersion: '0.1',
    langCode: 'pt',
    systemLangCode: 'pt-BR',
  });
  c.setLogLevel(import.meta.env.DEV ? LogLevel.ERROR : LogLevel.NONE);
  return c;
}

async function connectOrFail(c: TelegramClient) {
  if (await c.connect()) return;
  await c.destroy().catch(() => {});
  throw new Error('WebSocket connection failed');
}

let clientPromise: Promise<TelegramClient> | null = null;

export function getClient(): Promise<TelegramClient> {
  if (clientPromise) return clientPromise;
  const { apiId, apiHash, session } = useApp.getState();
  if (!apiId || !apiHash || !session) return Promise.reject(new NotConnectedError('Conecte o seu Telegram primeiro.'));
  clientPromise = (async () => {
    let c: TelegramClient;
    try {
      c = build(apiId, apiHash, session);
    } catch {
      useApp.getState().setSession(undefined, undefined);
      throw new NotConnectedError('A sessão salva estava corrompida. Entre de novo nas Configurações.');
    }
    await connectOrFail(c);
    if (!(await c.isUserAuthorized())) {
      await c.disconnect().catch(() => {});
      useApp.getState().setSession(undefined, undefined);
      throw new NotConnectedError('A sessão do Telegram expirou. Entre de novo nas Configurações.');
    }
    return c;
  })();
  clientPromise.catch(() => {
    clientPromise = null;
  });
  return clientPromise;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function waitText(s: number) {
  if (s < 90) return `${s} segundos`;
  if (s < 5400) return `${Math.ceil(s / 60)} minutos`;
  return `${Math.ceil(s / 3600)} horas`;
}

/** Converte os erros do Telegram em frases que a pessoa entende. */
export function friendlyError(e: unknown): string {
  if (e instanceof errors.FloodWaitError)
    return `O Telegram pediu para esperar ${waitText(e.seconds)} antes de tentar de novo.`;
  const err = e as { errorMessage?: string; message?: string };
  const code = err?.errorMessage || err?.message || String(e);
  const map: Record<string, string> = {
    API_ID_INVALID: 'O api_id ou o api_hash estão errados. Confira em my.telegram.org.',
    API_ID_PUBLISHED_FLOOD: 'Essa chave foi bloqueada pelo Telegram. Crie outra em my.telegram.org.',
    PHONE_NUMBER_INVALID: 'Número inválido. Use o formato com DDI, por exemplo +55 11 91234-5678.',
    PHONE_NUMBER_BANNED: 'Este número está banido do Telegram.',
    PHONE_NUMBER_FLOOD: 'Muitas tentativas com este número. Espere um pouco e tente de novo.',
    PHONE_CODE_INVALID: 'Código incorreto. Confira o código que chegou no app do Telegram.',
    PHONE_CODE_EXPIRED: 'Esse código expirou. Peça um novo.',
    PHONE_CODE_EMPTY: 'Digite o código.',
    PASSWORD_HASH_INVALID: 'Senha incorreta.',
    SIGN_UP_REQUIRED: 'Este número não tem conta no Telegram. Crie a conta pelo app primeiro.',
    CHANNEL_PRIVATE: 'Você não participa mais desse canal ou ele é privado.',
    CHANNEL_INVALID: 'Canal não encontrado.',
    INVITE_HASH_EXPIRED: 'Esse link de convite expirou.',
    INVITE_HASH_INVALID: 'Esse link de convite não é válido.',
    USERNAME_NOT_OCCUPIED: 'Não existe canal com esse nome.',
    USERNAME_INVALID: 'Esse nome de canal não é válido.',
    AUTH_KEY_UNREGISTERED: 'A sessão expirou. Entre de novo nas Configurações.',
    SESSION_REVOKED: 'A sessão foi encerrada pelo Telegram. Entre de novo nas Configurações.',
    'Password is empty': 'Digite a senha.',
  };
  if (map[code]) return map[code];
  if (/Not connected|WebSocket|websocket/i.test(code))
    return 'Sem conexão com o Telegram. Verifique sua internet e desligue VPN ou bloqueador de anúncios, se houver, e tente de novo.';
  return code;
}

// ---------- login ----------

function meInfo(u: Api.User): Me {
  return {
    name: [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username || 'Você',
    username: u.username ?? undefined,
    phone: u.phone ?? undefined,
  };
}

/** Passo a passo do login: enviar código → confirmar código → (senha, se houver). */
export class LoginFlow {
  private c: TelegramClient;
  private phone = '';
  private hash = '';
  private apiId: number;
  private apiHash: string;

  constructor(apiId: number, apiHash: string) {
    this.apiId = apiId;
    this.apiHash = apiHash;
    this.c = build(apiId, apiHash);
  }

  async sendCode(phone: string) {
    if (!this.c.connected) {
      try {
        await connectOrFail(this.c);
      } catch (e) {
        this.c = build(this.apiId, this.apiHash);
        throw e;
      }
    }
    this.phone = phone.replace(/[^\d+]/g, '');
    const r = await this.c.sendCode({ apiId: this.apiId, apiHash: this.apiHash }, this.phone);
    this.hash = r.phoneCodeHash;
    return r.isCodeViaApp;
  }

  async submitCode(code: string): Promise<'ok' | 'password'> {
    try {
      const r = await this.c.invoke(
        new Api.auth.SignIn({ phoneNumber: this.phone, phoneCodeHash: this.hash, phoneCode: code.trim() }),
      );
      if (r instanceof Api.auth.AuthorizationSignUpRequired) throw new Error('SIGN_UP_REQUIRED');
      await this.finish();
      return 'ok';
    } catch (e) {
      if ((e as { errorMessage?: string }).errorMessage === 'SESSION_PASSWORD_NEEDED') return 'password';
      throw e;
    }
  }

  async passwordHint() {
    const p = await this.c.invoke(new Api.account.GetPassword());
    return p.hint ?? undefined;
  }

  async submitPassword(password: string) {
    let err: unknown;
    try {
      await this.c.signInWithPassword(
        { apiId: this.apiId, apiHash: this.apiHash },
        {
          password: async () => password,
          onError: async (e) => {
            err = e;
            return true;
          },
        },
      );
    } catch (e) {
      throw err ?? e;
    }
    await this.finish();
  }

  private async finish() {
    const me = (await this.c.getMe()) as Api.User;
    const session = (this.c.session as StringSession).save();
    useApp.getState().setCredentials(this.apiId, this.apiHash);
    useApp.getState().setSession(session, meInfo(me));
    clientPromise = Promise.resolve(this.c);
  }

  async cancel() {
    await this.c.disconnect().catch(() => {});
  }
}

/** Valida a chave tentando conectar (não precisa de login). */
export async function testCredentials(apiId: number, apiHash: string) {
  const c = build(apiId, apiHash);
  try {
    await connectOrFail(c);
    await c.invoke(new Api.help.GetConfig());
  } finally {
    await c.disconnect().catch(() => {});
  }
}

export async function logout() {
  try {
    const c = await getClient();
    await c.invoke(new Api.auth.LogOut());
    await c.disconnect();
  } catch {
    /* sessão já inválida: só limpa */
  }
  clientPromise = null;
  useApp.getState().setSession(undefined, undefined);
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

function channelInfo(e: Api.Channel | Api.Chat): ChannelInfo {
  const isChannel = e instanceof Api.Channel;
  return {
    id: e.id.toString(),
    accessHash: isChannel ? e.accessHash?.toString() : undefined,
    kind: isChannel ? 'channel' : 'chat',
    title: e.title,
    username: isChannel ? (e.username ?? undefined) : undefined,
    noforwards: !!e.noforwards,
    broadcast: isChannel ? !!e.broadcast : false,
    members: e.participantsCount ?? undefined,
  };
}

export async function listChannels(): Promise<ChannelInfo[]> {
  const c = await getClient();
  const out: ChannelInfo[] = [];
  for await (const d of c.iterDialogs({})) {
    const e = d.entity;
    if (e instanceof Api.Channel) out.push(channelInfo(e));
    else if (e instanceof Api.Chat && !e.deactivated && !e.migratedTo) out.push(channelInfo(e));
  }
  return out;
}

export const looksLikeLink = (s: string) => /t\.me\/|telegram\.me\/|^@\w{4,}/i.test(s.trim());

/** Aceita t.me/nome, @nome, t.me/+convite, t.me/joinchat/convite e t.me/c/123/45. */
export async function resolveLink(input: string, known: ChannelInfo[]): Promise<ChannelInfo> {
  const c = await getClient();
  const s = input.trim();
  const notMember = 'Você ainda não participa desse canal. Entre nele pelo app do Telegram e tente de novo.';

  let m = s.match(/(?:t\.me|telegram\.me)\/(?:\+|joinchat\/)([\w-]+)/i);
  if (m) {
    const r = await c.invoke(new Api.messages.CheckChatInvite({ hash: m[1] }));
    if (r instanceof Api.ChatInviteAlready && (r.chat instanceof Api.Channel || r.chat instanceof Api.Chat))
      return channelInfo(r.chat);
    throw new Error(notMember);
  }
  m = s.match(/(?:t\.me|telegram\.me)\/c\/(\d+)/i);
  if (m) {
    const found = known.find((k) => k.id === m![1]);
    if (found) return found;
    throw new Error(notMember);
  }
  m = s.match(/(?:t\.me\/|telegram\.me\/|@)([A-Za-z]\w{3,})/i);
  if (m) {
    const e = await c.getEntity(m[1]);
    if (e instanceof Api.Channel || e instanceof Api.Chat) return channelInfo(e);
    throw new Error('Esse link é de uma pessoa ou bot, não de um canal.');
  }
  throw new Error('Não reconheci esse link.');
}

export function peerOf(course: Pick<Course, 'id' | 'kind' | 'accessHash'>) {
  return course.kind === 'channel'
    ? new Api.InputPeerChannel({ channelId: bigInt(course.id), accessHash: bigInt(course.accessHash ?? '0') })
    : new Api.InputPeerChat({ chatId: bigInt(course.id) });
}

export async function fetchAvatar(course: Course): Promise<string | null> {
  const c = await getClient();
  const buf = (await c.downloadProfilePhoto(peerOf(course), { isBig: false })) as Buffer | undefined;
  if (!buf || !buf.length) return null;
  return 'data:image/jpeg;base64,' + Buffer.from(buf).toString('base64');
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

function parseMessage(m: Api.TypeMessage): Item | null {
  if (!(m instanceof Api.Message)) return null;
  const text = m.message ?? '';
  const media = m.media;

  if (media instanceof Api.MessageMediaDocument && media.document instanceof Api.Document) {
    const d = media.document;
    let fileName: string | undefined;
    let duration: number | undefined;
    let isVideo = false;
    let isAudio = false;
    for (const a of d.attributes) {
      if (a instanceof Api.DocumentAttributeFilename) fileName = a.fileName;
      else if (a instanceof Api.DocumentAttributeVideo) {
        if (a.roundMessage) return null;
        isVideo = true;
        duration = a.duration;
      } else if (a instanceof Api.DocumentAttributeAnimated || a instanceof Api.DocumentAttributeSticker) return null;
      else if (a instanceof Api.DocumentAttributeAudio) {
        isAudio = true;
        duration = duration ?? a.duration;
      }
    }
    const mime = d.mimeType || 'application/octet-stream';
    const kind: ItemKind =
      isVideo || mime.startsWith('video/') ? 'video' : isAudio || mime.startsWith('audio/') ? 'audio' : 'file';
    return {
      id: m.id,
      date: m.date,
      kind,
      text,
      fileName,
      size: Number(d.size.toString()),
      mime,
      duration: duration ? Math.round(duration) : undefined,
    };
  }

  if ((!media || media instanceof Api.MessageMediaWebPage) && text && text.length <= 160) {
    return { id: m.id, date: m.date, kind: 'text', text };
  }
  return null;
}

/** Lê o canal da mensagem mais antiga para a mais nova (só as depois de `minId`). */
export async function fetchItems(
  course: Course,
  minId: number,
  onProgress: (done: number, total: number) => void,
): Promise<Item[]> {
  const c = await getClient();
  const peer = peerOf(course);
  const head = await c.getMessages(peer, { limit: 1 });
  const newest = head[0]?.id ?? 0;
  const total = minId ? Math.max(newest - minId, 1) : Math.max(head.total ?? newest, 1);
  const items: Item[] = [];
  let seen = 0;
  for await (const m of c.iterMessages(peer, { reverse: true, minId, waitTime: 0 })) {
    seen++;
    const it = parseMessage(m);
    if (it) items.push(it);
    if (seen % 50 === 0) onProgress(seen, total);
  }
  onProgress(total, total);
  return items;
}

// ---------- leitura de arquivos por partes (streaming) ----------

interface MediaRef {
  location: Api.TypeInputFileLocation;
  dcId: number;
  size: number;
  mime: string;
  name: string;
}

export const mediaKey = (courseId: string, msgId: number) => `${courseId}_${msgId}`;

const refs = new Map<string, Promise<MediaRef>>();

async function resolveRef(key: string): Promise<MediaRef> {
  const [courseId, msgId] = key.split('_');
  const course = useApp.getState().courses.find((c) => c.id === courseId);
  if (!course) throw new Error('Curso não encontrado.');
  const c = await getClient();
  const [m] = await c.getMessages(peerOf(course), { ids: [Number(msgId)] });
  if (!m || !(m.media instanceof Api.MessageMediaDocument) || !(m.media.document instanceof Api.Document))
    throw new Error('Este arquivo foi apagado do canal.');
  const d = m.media.document;
  const info = utils.getFileInfo(m.media);
  const fn = d.attributes.find((a) => a instanceof Api.DocumentAttributeFilename) as
    Api.DocumentAttributeFilename | undefined;
  return {
    location: info.location,
    dcId: info.dcId ?? d.dcId,
    size: Number(d.size.toString()),
    mime: d.mimeType || 'application/octet-stream',
    name: fn?.fileName ?? `arquivo-${msgId}`,
  };
}

function getRef(key: string) {
  let p = refs.get(key);
  if (!p) {
    p = resolveRef(key);
    refs.set(key, p);
    p.catch(() => refs.delete(key));
  }
  return p;
}

const CHUNK = 512 * 1024;
const MAX_CACHED = 48; // ~24 MB em memória
const chunks = new Map<string, Promise<Uint8Array>>();

async function fetchChunk(ref: MediaRef, offset: number): Promise<Uint8Array> {
  const c = await getClient();
  let dc = ref.dcId;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const sender = await c.getSender(dc);
      const r = await c.invokeWithSender(
        new Api.upload.GetFile({ location: ref.location, offset: bigInt(offset), limit: CHUNK }),
        sender,
      );
      if (!(r instanceof Api.upload.File)) throw new Error('Formato de arquivo não suportado.');
      return new Uint8Array(r.bytes);
    } catch (e) {
      lastErr = e;
      if (e instanceof errors.FileMigrateError) dc = e.newDc;
      else if (e instanceof errors.FloodWaitError) await sleep((e.seconds + 1) * 1000);
      else if ((e as { errorMessage?: string }).errorMessage === 'TIMEOUT') await sleep(1000);
      else throw e;
    }
  }
  throw lastErr;
}

function loadChunk(key: string, ref: MediaRef, offset: number) {
  const ck = `${key}@${offset}`;
  const hit = chunks.get(ck);
  if (hit) {
    chunks.delete(ck);
    chunks.set(ck, hit);
    return hit;
  }
  const p = fetchChunk(ref, offset);
  chunks.set(ck, p);
  p.catch(() => chunks.delete(ck));
  while (chunks.size > MAX_CACHED) chunks.delete(chunks.keys().next().value!);
  return p;
}

function dropKey(key: string) {
  refs.delete(key);
  for (const k of [...chunks.keys()]) if (k.startsWith(key + '@')) chunks.delete(k);
}

async function rangeOf(key: string, ref: MediaRef, start: number, end?: number) {
  const total = ref.size;
  if (start >= total) return { bytes: new Uint8Array(0), total, mime: ref.mime };
  const first = Math.floor(start / CHUNK) * CHUNK;
  const last = Math.min(end ?? Infinity, total - 1, first + 2 * CHUNK - 1); // até 1 MB por resposta
  const offs: number[] = [];
  for (let off = first; off <= last; off += CHUNK) offs.push(off);
  const bufs = await Promise.all(offs.map((o) => loadChunk(key, ref, o)));

  // Já pede os próximos pedaços para o vídeo não engasgar.
  for (let i = 1; i <= 3; i++) {
    const off = offs[offs.length - 1] + i * CHUNK;
    if (off < total) loadChunk(key, ref, off).catch(() => {});
  }

  const joined = new Uint8Array(bufs.reduce((n, b) => n + b.length, 0));
  let p = 0;
  for (const b of bufs) {
    joined.set(b, p);
    p += b.length;
  }
  const from = start - first;
  const to = Math.min(last - first + 1, joined.length);
  return { bytes: joined.slice(from, to), total, mime: ref.mime };
}

export async function readRange(key: string, start: number, end?: number) {
  const ref = await getRef(key);
  try {
    return await rangeOf(key, ref, start, end);
  } catch (e) {
    if (/FILE_REFERENCE/.test((e as { errorMessage?: string }).errorMessage ?? '')) {
      dropKey(key);
      return rangeOf(key, await getRef(key), start, end);
    }
    throw e;
  }
}
