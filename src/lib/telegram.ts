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
import { OtherTabError, ensureOwner, onRelease } from './tabLock';

export class NotConnectedError extends Error {}

/**
 * Cliente que para de vez quando esta aba solta a vez para outra (ver tabLock.ts): depois de
 * `retire`, nada nele conecta de novo, nem as conexões extras que o GramJS abre para baixar arquivos.
 */
class TabClient extends TelegramClient {
  retired = false;

  override async connect() {
    if (this.retired) throw new OtherTabError();
    const ok = await super.connect();
    // Soltou a vez enquanto conectava: fecha de novo.
    if (this.retired) {
      await this.destroy().catch(() => {});
      throw new OtherTabError();
    }
    return ok;
  }

  override _borrowExportedSender(...args: Parameters<TelegramClient['_borrowExportedSender']>) {
    if (this.retired) return Promise.reject(new OtherTabError());
    return super._borrowExportedSender(...args);
  }
}

/** Clientes abertos por esta aba (o da sessão, o do login e o do teste da chave). */
const live = new Set<TabClient>();

/** Fecha o cliente de vez: a conexão principal, as extras e as que ainda estiverem abrindo. */
async function retire(c: TabClient) {
  c.retired = true;
  live.delete(c);
  // O GramJS não fecha as conexões extras no disconnect (só 30 s depois de pararem de ser usadas).
  const timeouts = (c as unknown as { _exportedSenderReleaseTimeouts?: Map<number, number> })
    ._exportedSenderReleaseTimeouts;
  timeouts?.forEach((t) => clearTimeout(t));
  const extras = [...c._exportedSenderPromises.values()].map((p) => p.then((s) => s?.disconnect()).catch(() => {}));
  await Promise.all([c.destroy().catch(() => {}), ...extras]);
}

function build(apiId: number, apiHash: string, session = '') {
  const c = new TabClient(new StringSession(session), apiId, apiHash, {
    connectionRetries: 5,
    useWSS: true,
    deviceModel: 'Learngram',
    systemVersion: 'Navegador',
    appVersion: '0.1',
    langCode: 'pt',
    systemLangCode: 'pt-BR',
  });
  c.setLogLevel(import.meta.env.DEV ? LogLevel.ERROR : LogLevel.NONE);
  live.add(c);
  return c;
}

const CONNECT_MS = 30_000;
const LOGOUT_MS = 8_000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('WebSocket connection timed out')), ms);
  });
  return Promise.race([p, limit]).finally(() => clearTimeout(timer));
}

async function connectOrFail(c: TabClient) {
  try {
    if (!(await withTimeout(c.connect(), CONNECT_MS))) throw new Error('WebSocket connection failed');
  } catch (e) {
    await retire(c);
    throw e;
  }
}

let clientPromise: Promise<TabClient> | null = null;

// Outra aba pediu a vez: fecha tudo o que esta aba abriu no Telegram antes de soltá-la.
onRelease(async () => {
  clientPromise = null;
  await Promise.all([...live].map(retire));
});

/** Erros que querem dizer que a sessão salva não vale mais: só entrando de novo. */
const DEAD_SESSION = new Set([
  'AUTH_KEY_UNREGISTERED',
  'AUTH_KEY_DUPLICATED',
  'SESSION_REVOKED',
  'SESSION_EXPIRED',
  'USER_DEACTIVATED',
  'USER_DEACTIVATED_BAN',
]);

const errorCode = (e: unknown) => {
  const err = e as { errorMessage?: string; message?: string } | undefined;
  return err?.errorMessage || err?.message || String(e);
};

/** Esquece a sessão que o Telegram encerrou, para o app pedir um novo login em vez de falhar sempre. */
function dropDeadSession() {
  const old = clientPromise;
  clientPromise = null;
  old?.then(retire).catch(() => {});
  if (useApp.getState().session) useApp.getState().setSession(undefined, undefined);
}

export function getClient(): Promise<TabClient> {
  if (clientPromise) return clientPromise;
  const { apiId, apiHash, session } = useApp.getState();
  if (!apiId || !apiHash || !session) return Promise.reject(new NotConnectedError('Conecte o seu Telegram primeiro.'));
  const p = (async () => {
    // Só a aba com a vez conecta: duas conexões com a mesma sessão fazem o Telegram derrubá-la.
    await ensureOwner();
    let c: TabClient;
    try {
      c = build(apiId, apiHash, session);
    } catch {
      useApp.getState().setSession(undefined, undefined);
      throw new NotConnectedError('A sessão salva estava corrompida. Entre de novo nas Configurações.');
    }
    try {
      await connectOrFail(c);
      if (await withTimeout(c.isUserAuthorized(), CONNECT_MS)) return c;
    } catch (e) {
      await retire(c);
      if (!DEAD_SESSION.has(errorCode(e))) throw e;
      // friendlyError também esquece a sessão encerrada.
      throw new NotConnectedError(friendlyError(e));
    }
    await retire(c);
    useApp.getState().setSession(undefined, undefined);
    throw new NotConnectedError('A sessão do Telegram expirou. Entre de novo nas Configurações.');
  })();
  clientPromise = p;
  p.catch(() => {
    if (clientPromise === p) clientPromise = null;
  });
  return p;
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
  const code = errorCode(e);
  // Sessão encerrada pelo Telegram no meio do uso: volta para a tela de login.
  if (DEAD_SESSION.has(code)) dropDeadSession();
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
    SESSION_EXPIRED: 'A sessão expirou. Entre de novo nas Configurações.',
    AUTH_KEY_DUPLICATED:
      'O Telegram encerrou a sessão deste navegador porque ela foi usada em duas conexões ao mesmo tempo (por exemplo, o Learngram aberto em duas abas). Entre de novo nas Configurações.',
    USER_DEACTIVATED: 'Esta conta do Telegram foi desativada.',
    USER_DEACTIVATED_BAN: 'Esta conta do Telegram foi banida.',
    'Password is empty': 'Digite a senha.',
  };
  if (map[code]) return map[code];
  if (/Not connected|WebSocket|websocket/i.test(code))
    return 'Sem conexão com o Telegram. Verifique sua internet e tente de novo. Redes de empresa ou escola, VPN e bloqueadores de anúncios podem barrar o Telegram.';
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

export interface SentCode {
  viaApp: boolean;
  length: number;
}

const DEFAULT_CODE_LENGTH = 5;

/** Passo a passo do login: enviar código → confirmar código → (senha, se houver). */
export class LoginFlow {
  private c: TabClient;
  private phone = '';
  private hash = '';
  private apiId: number;
  private apiHash: string;

  constructor(apiId: number, apiHash: string) {
    this.apiId = apiId;
    this.apiHash = apiHash;
    this.c = build(apiId, apiHash);
  }

  async sendCode(phone: string): Promise<SentCode> {
    await ensureOwner();
    if (!this.c.connected) {
      try {
        await connectOrFail(this.c);
      } catch (e) {
        this.c = build(this.apiId, this.apiHash);
        throw e;
      }
    }
    this.phone = phone.replace(/[^\d+]/g, '');
    const r = await this.requestCode();
    this.hash = r.phoneCodeHash;
    return {
      viaApp: r.type instanceof Api.auth.SentCodeTypeApp,
      length: ('length' in r.type && r.type.length) || DEFAULT_CODE_LENGTH,
    };
  }

  private async requestCode(retry = true): Promise<Api.auth.SentCode> {
    try {
      const r = await this.c.invoke(
        new Api.auth.SendCode({
          phoneNumber: this.phone,
          apiId: this.apiId,
          apiHash: this.apiHash,
          settings: new Api.CodeSettings({}),
        }),
      );
      if (r instanceof Api.auth.SentCodeSuccess) throw new Error('logged in right after sending the code');
      return r;
    } catch (e) {
      if (retry && errorCode(e) === 'AUTH_RESTART') return this.requestCode(false);
      throw e;
    }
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
    // Outra aba pediu a vez no meio do login: esta já fechou a conexão, então o login não vale.
    if (this.c.retired) throw new OtherTabError();
    useApp.getState().setCredentials(this.apiId, this.apiHash);
    useApp.getState().setSession(session, meInfo(me));
    clientPromise = Promise.resolve(this.c);
  }

  async cancel() {
    await retire(this.c);
  }
}

/** Valida a chave tentando conectar (não precisa de login). */
export async function testCredentials(apiId: number, apiHash: string) {
  await ensureOwner();
  const c = build(apiId, apiHash);
  try {
    await connectOrFail(c);
    await c.invoke(new Api.help.GetConfig());
  } finally {
    await retire(c);
  }
}

export async function logout(): Promise<boolean> {
  let ended = true;
  try {
    await withTimeout(
      getClient().then((c) => c.invoke(new Api.auth.LogOut())),
      LOGOUT_MS,
    );
  } catch (e) {
    ended = e instanceof NotConnectedError || DEAD_SESSION.has(errorCode(e));
  }
  clientPromise = null;
  live.forEach((c) => void retire(c));
  useApp.getState().setSession(undefined, undefined);
  return ended;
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
  const hit = refs.get(key);
  if (hit) return hit;
  const p = resolveRef(key);
  refs.set(key, p);
  p.catch(() => {
    if (refs.get(key) === p) refs.delete(key);
  });
  return p;
}

const CHUNK = 512 * 1024;
const MAX_CACHED = 48; // ~24 MB em memória
const chunks = new Map<string, Promise<Uint8Array>>();

// Ao soltar a vez, o cliente que buscava esses pedaços fecha, e o GramJS não rejeita os pedidos que
// estavam a caminho: eles ficam pendurados. Se a aba retomasse a vez no mesmo trecho do vídeo, ela
// reaproveitaria esses pedidos e o vídeo travaria. Então esquece tudo e, ao voltar, busca de novo.
onRelease(async () => {
  refs.clear();
  chunks.clear();
});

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
  // Só apaga se ainda for este pedido: um antigo que falhe depois não derruba o novo.
  p.catch(() => {
    if (chunks.get(ck) === p) chunks.delete(ck);
  });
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

// ---------- sincronização pelas Mensagens Salvas ----------

/** Nome do arquivo com o progresso, enviado às Mensagens Salvas da própria pessoa. */
export const SYNC_FILE = 'learngram-progresso.json';
const SYNC_TAG = '#learngramsync';
const SYNC_CAPTION =
  'Progresso do Learngram: seus cursos e as aulas concluídas. O app usa esta mensagem para levar o progresso ' +
  `aos seus outros aparelhos. Não apague nem edite. ${SYNC_TAG}`;

/** Mensagem com o arquivo de sincronização. `version` é o id do arquivo, que muda a cada gravação. */
export interface SyncFile {
  msgId: number;
  version: string;
}

/** Outro aparelho gravou o arquivo entre a leitura e a gravação deste: é preciso juntar de novo. */
export class SyncConflictError extends Error {}

const self = () => new Api.InputPeerSelf();
const syncMessages = new Map<number, Api.Message>();

function syncDocument(m: unknown): Api.Document | undefined {
  if (!(m instanceof Api.Message) || m.fwdFrom) return undefined;
  const media = m.media;
  if (!(media instanceof Api.MessageMediaDocument) || !(media.document instanceof Api.Document)) return undefined;
  const doc = media.document;
  return doc.attributes.some((a) => a instanceof Api.DocumentAttributeFilename && a.fileName === SYNC_FILE)
    ? doc
    : undefined;
}

const isSyncMessage = (m: unknown): m is Api.Message => syncDocument(m) !== undefined;

/** Cada gravação sobe um arquivo novo, com id novo: serve de versão sem depender do relógio. */
const versionOf = (m: Api.Message) => syncDocument(m)!.id.toString();

function remember(m: Api.Message): SyncFile {
  syncMessages.set(m.id, m);
  return { msgId: m.id, version: versionOf(m) };
}

/**
 * Procura o arquivo nas Mensagens Salvas: a mensagem já conhecida e, com `search` (ou se ela
 * sumiu), a busca. Pode achar mais de um, se dois aparelhos criaram o arquivo ao mesmo tempo.
 */
export async function listSyncFiles(knownId?: number, search = true): Promise<SyncFile[]> {
  const c = await getClient();
  const found = new Map<number, Api.Message>();
  const add = (list: unknown[]) => list.filter(isSyncMessage).forEach((m) => found.set(m.id, m));
  if (knownId) add(await c.getMessages(self(), { ids: [knownId] }));
  if (search || !found.size) {
    const filter = new Api.InputMessagesFilterDocument();
    add(await c.getMessages(self(), { search: SYNC_TAG, filter, limit: 20 }));
    // A busca por texto pode não achar a legenda: confere os documentos mais recentes.
    if (!found.size) add(await c.getMessages(self(), { filter, limit: 100 }));
  }
  return [...found.values()].map(remember);
}

/** Baixa o texto do arquivo de sincronização. */
export async function downloadSyncFile(msgId: number): Promise<string> {
  const c = await getClient();
  let m = syncMessages.get(msgId);
  if (!m) {
    const [found] = await c.getMessages(self(), { ids: [msgId] });
    if (!isSyncMessage(found)) throw new Error('O arquivo de sincronização foi apagado das Mensagens Salvas.');
    m = found;
  }
  const buf = (await c.downloadMedia(m)) as Buffer | undefined;
  if (!buf) throw new Error('Não deu para baixar o arquivo de sincronização.');
  return new TextDecoder().decode(buf);
}

function messageIn(r: Api.TypeUpdates): Api.Message | undefined {
  const updates = r instanceof Api.Updates || r instanceof Api.UpdatesCombined ? r.updates : [];
  for (const u of updates)
    if ((u instanceof Api.UpdateNewMessage || u instanceof Api.UpdateEditMessage) && u.message instanceof Api.Message)
      return u.message;
  return undefined;
}

/**
 * Grava o JSON nas Mensagens Salvas. Com `msgId`, troca o arquivo da mesma mensagem; se ela
 * sumiu ou não puder mais ser editada, envia uma nova (e apaga a antiga).
 *
 * Com `expected` (a versão lida antes de juntar), confere logo antes de trocar o arquivo se
 * outro aparelho gravou nesse meio-tempo e, se gravou, recusa com SyncConflictError em vez de
 * apagar o que ele enviou.
 */
export async function uploadSyncFile(json: string, msgId?: number, expected?: string): Promise<SyncFile> {
  const c = await getClient();
  const media = async () =>
    new Api.InputMediaUploadedDocument({
      file: await c.uploadFile({
        file: new File([json], SYNC_FILE, { type: 'application/json' }),
        workers: 1,
      }),
      mimeType: 'application/json',
      forceFile: true,
      attributes: [new Api.DocumentAttributeFilename({ fileName: SYNC_FILE })],
    });

  let old: number | undefined;
  let input: Api.InputMediaUploadedDocument | undefined;
  if (msgId) {
    // Sobe o arquivo antes de conferir: assim sobra só um instante entre a conferência e a troca.
    input = await media();
    if (expected !== undefined) {
      const [now] = await c.getMessages(self(), { ids: [msgId] });
      if (isSyncMessage(now) && versionOf(now) !== expected) {
        remember(now);
        throw new SyncConflictError('Outro aparelho gravou o progresso ao mesmo tempo.');
      }
    }
    try {
      const r = await c.invoke(
        new Api.messages.EditMessage({ peer: self(), id: msgId, media: input, message: SYNC_CAPTION }),
      );
      const m = messageIn(r);
      if (isSyncMessage(m)) return remember(m);
      syncMessages.delete(msgId);
      const [edited] = await c.getMessages(self(), { ids: [msgId] });
      // Sem a versão nova, a próxima sincronização baixa o arquivo de novo, por garantia.
      return isSyncMessage(edited) ? remember(edited) : { msgId, version: '' };
    } catch (e) {
      const code = (e as { errorMessage?: string }).errorMessage;
      if (code === 'MESSAGE_EDIT_TIME_EXPIRED') old = msgId;
      else if (code !== 'MESSAGE_ID_INVALID') throw e;
      syncMessages.delete(msgId);
    }
  }

  const r = await c.invoke(
    new Api.messages.SendMedia({ peer: self(), media: input ?? (await media()), message: SYNC_CAPTION }),
  );
  if (old) await deleteSyncFiles([old]).catch(() => {});
  const m = messageIn(r);
  if (isSyncMessage(m)) return remember(m);
  const [newest] = (await listSyncFiles()).sort((a, b) => b.msgId - a.msgId);
  if (!newest) throw new Error('Não deu para salvar o progresso nas Mensagens Salvas.');
  return newest;
}

/** Apaga cópias repetidas do arquivo de sincronização. */
export async function deleteSyncFiles(ids: number[]) {
  if (!ids.length) return;
  const c = await getClient();
  await c.deleteMessages(self(), ids, { revoke: true });
  for (const id of ids) syncMessages.delete(id);
}
