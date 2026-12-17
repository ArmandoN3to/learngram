/*
 * Service worker do Learngram.
 *
 * O <video> e os links de download pedem "stream/<chave>" com um cabeçalho Range.
 * Este worker repassa o pedido para a aba aberta do Learngram (que é quem fala com o
 * Telegram) e devolve os bytes como se viessem de um servidor comum. Assim o vídeo
 * toca e avança sem baixar o arquivo inteiro antes, e nada passa por servidor nenhum.
 *
 * Com o Learngram aberto em várias abas, só uma fala com o Telegram (src/lib/tabLock.ts) e
 * as outras respondem com erro. Por isso o worker pergunta a todas as abas, e não só à que fez
 * o pedido (que pode nem ser o Learngram: um vídeo ou PDF aberto numa aba nova), e fica com a
 * primeira resposta que trouxer os bytes.
 */

const PREFIX = new URL('./stream/', self.registration.scope).pathname;
const pending = new Map();

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('message', (e) => {
  const d = e.data;
  if (d && d.reqId && pending.has(d.reqId)) pending.get(d.reqId)(d);
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(PREFIX)) return;
  e.respondWith(handle(e, url));
});

async function ask(msg) {
  const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  // Abas que são o próprio arquivo aberto (stream/...) não respondem: só as do app.
  const asked = all.filter((c) => !new URL(c.url).pathname.startsWith(PREFIX));
  if (!asked.length) return { error: 'Abra o Learngram em uma aba para assistir.' };
  const reqId = Math.random().toString(36).slice(2) + Date.now().toString(36);
  return new Promise((resolve) => {
    let left = asked.length;
    let failure;
    const done = (d) => {
      clearTimeout(timer);
      pending.delete(reqId);
      resolve(d);
    };
    const timer = setTimeout(() => done(failure || { error: 'O Telegram demorou demais para responder.' }), 90000);
    pending.set(reqId, (d) => {
      if (!d.error) return done(d);
      // Prefere o erro da aba que fala com o Telegram ao "está aberto em outra aba" das demais.
      if (!failure || failure.otherTab) failure = d;
      if (--left === 0) done(failure);
    });
    asked.forEach((c) => c.postMessage({ ...msg, reqId }));
  });
}

function contentDisposition(kind, name) {
  const safe = (name || 'arquivo').replace(/["\\\r\n]/g, '');
  return `${kind}; filename="${safe.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}

async function handle(e, url) {
  const key = decodeURIComponent(url.pathname.slice(PREFIX.length));
  const download = url.searchParams.get('download');
  const inline = url.searchParams.get('inline');
  const range = e.request.headers.get('range');

  let start = 0;
  let end;
  if (range) {
    const m = /bytes=(\d+)-(\d*)/.exec(range);
    if (m) {
      start = Number(m[1]);
      if (m[2]) end = Number(m[2]);
    }
  }

  // Arquivo inteiro (download ou abrir PDF): entrega em sequência, pedaço por pedaço.
  if (!range && (download !== null || inline !== null)) {
    const first = await ask({ type: 'chunk', key, start: 0 });
    if (first.error) return new Response(first.error, { status: 502 });
    let offset = first.bytes.byteLength;
    const total = first.total;
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(first.bytes));
        if (offset >= total) controller.close();
      },
      async pull(controller) {
        if (offset >= total) return controller.close();
        const r = await ask({ type: 'chunk', key, start: offset });
        if (r.error || !r.bytes.byteLength) return controller.error(new Error(r.error || 'vazio'));
        offset += r.bytes.byteLength;
        controller.enqueue(new Uint8Array(r.bytes));
        if (offset >= total) controller.close();
      },
    });
    const headers = {
      'Content-Type': first.mime || 'application/octet-stream',
      'Content-Length': String(total),
      'Content-Disposition': contentDisposition(download !== null ? 'attachment' : 'inline', download || inline),
      'Accept-Ranges': 'bytes',
    };
    return new Response(stream, { status: 200, headers });
  }

  const r = await ask({ type: 'chunk', key, start, end });
  if (r.error) return new Response(r.error, { status: 502 });
  if (start >= r.total) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${r.total}` } });
  }
  const len = r.bytes.byteLength;
  return new Response(r.bytes, {
    status: 206,
    headers: {
      'Content-Type': r.mime || 'application/octet-stream',
      'Content-Range': `bytes ${start}-${start + len - 1}/${r.total}`,
      'Content-Length': String(len),
      'Accept-Ranges': 'bytes',
    },
  });
}
