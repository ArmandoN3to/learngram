/**
 * Ponte entre o service worker (que atende o <video>) e o GramJS (que busca os bytes).
 * Se o navegador não permitir service worker, há um modo alternativo que baixa o
 * arquivo inteiro para a memória antes de tocar/salvar.
 */
import { notifications } from '@mantine/notifications';
import type { readRange as ReadRange } from './telegram';
import { OTHER_TAB_MESSAGE, tabCanConnect } from './tabLock';

/** O GramJS é pesado: só carrega na primeira vez que um vídeo ou arquivo pede bytes. */
const telegram = () => import('./telegram');
const readRange: typeof ReadRange = async (...args) => (await telegram()).readRange(...args);
const friendlyError = async (e: unknown) => (await telegram()).friendlyError(e);

const SW_RELOAD = 'learngram-sw-reload';
let installed = false;

export function installStreamBridge() {
  if (installed || !('serviceWorker' in navigator)) return;
  installed = true;
  navigator.serviceWorker.addEventListener('message', async (e: MessageEvent) => {
    const d = e.data;
    if (!d || d.type !== 'chunk') return;
    const sw = e.source as ServiceWorker | null;
    const reply = (msg: object, transfer: Transferable[] = []) => sw?.postMessage({ ...msg, reqId: d.reqId }, transfer);
    // Só a aba com a vez busca bytes no Telegram. O worker pergunta a todas as abas quando não
    // sabe de qual veio o pedido (um download, por exemplo) e fica com a resposta da dona.
    if (!tabCanConnect()) return reply({ error: OTHER_TAB_MESSAGE, otherTab: true });
    try {
      const r = await readRange(d.key, d.start, d.end);
      const buf = r.bytes.buffer as ArrayBuffer;
      reply({ bytes: buf, total: r.total, mime: r.mime }, [buf]);
    } catch (err) {
      reply({ error: await friendlyError(err) });
    }
  });
}

/** true = streaming pelo service worker; false = modo alternativo; null = ainda verificando */
export let swOk: boolean | null = null;
let ready: Promise<boolean> | null = null;

export function ensureServiceWorker(): Promise<boolean> {
  if (ready) return ready;
  ready = (async () => {
    try {
      if (!('serviceWorker' in navigator)) return false;
      await navigator.serviceWorker.register('./sw.js', { scope: './' });
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await Promise.race([
          new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true })),
          new Promise((r) => setTimeout(r, 4000)),
        ]);
      }
      if (navigator.serviceWorker.controller) {
        sessionStorage.removeItem(SW_RELOAD);
        return true;
      }
      // Recarregamento forçado (Ctrl+Shift+R) desliga o worker nesta aba: recarrega uma vez.
      if (!sessionStorage.getItem(SW_RELOAD)) {
        sessionStorage.setItem(SW_RELOAD, '1');
        location.reload();
      }
      return false;
    } catch {
      return false;
    }
  })().then((ok) => {
    swOk = ok;
    return ok;
  });
  return ready;
}

export function streamUrl(key: string, opts?: { download?: string; inline?: string }) {
  const u = new URL(`stream/${encodeURIComponent(key)}`, document.baseURI);
  if (opts?.download) u.searchParams.set('download', opts.download);
  if (opts?.inline) u.searchParams.set('inline', opts.inline);
  return u.toString();
}

// ---------- modo alternativo (sem service worker) ----------

export async function fetchWhole(
  key: string,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
) {
  const parts: Uint8Array[] = [];
  let offset = 0;
  let total = Infinity;
  let mime = 'application/octet-stream';
  while (offset < total) {
    if (signal?.aborted) throw new DOMException('cancelado', 'AbortError');
    const r = await readRange(key, offset);
    if (!r.bytes.length) break;
    parts.push(r.bytes);
    offset += r.bytes.length;
    total = r.total;
    mime = r.mime;
    onProgress?.(offset, total);
  }
  return new Blob(parts as BlobPart[], { type: mime });
}

/**
 * Clique em "Baixar"/"Abrir". Com service worker o link funciona sozinho;
 * sem ele, baixa para a memória mostrando o progresso e entrega o arquivo.
 */
export function handleFileClick(e: React.MouseEvent, key: string, name: string, mode: 'download' | 'inline') {
  if (swOk === true) return;
  e.preventDefault();
  const win = mode === 'inline' ? window.open('', '_blank') : null;
  const id = `dl-${key}`;
  notifications.show({
    id,
    loading: true,
    title: name,
    message: 'Baixando do Telegram… 0%',
    autoClose: false,
    withCloseButton: false,
  });
  fetchWhole(key, (d, t) =>
    notifications.update({
      id,
      loading: true,
      title: name,
      message: `Baixando do Telegram… ${Math.round((d / t) * 100)}%`,
      autoClose: false,
    }),
  )
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      if (win) win.location.href = url;
      else {
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      notifications.update({ id, loading: false, color: 'green', title: name, message: 'Pronto.', autoClose: 3000 });
    })
    .catch(async (err) => {
      win?.close();
      notifications.update({
        id,
        loading: false,
        color: 'red',
        title: name,
        message: await friendlyError(err),
        autoClose: 6000,
      });
    });
}
