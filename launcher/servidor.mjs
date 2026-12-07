/**
 * Servidor local do Learngram: entrega a pasta dist/ em http://localhost:5174,
 * só para este computador (127.0.0.1 e ::1). Não guarda nem recebe dados:
 * a chave, a sessão e o progresso ficam no navegador.
 */
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { createReadStream, existsSync, statSync, appendFileSync } from 'node:fs';
import { extname, join, normalize, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', 'dist');
const PORT = Number(process.env.LEARNGRAM_PORT || 5174);
const LOG = join(HERE, 'servidor.log');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

const log = (msg) => {
  try {
    appendFileSync(LOG, `[${new Date().toISOString()}] ${msg}\n`);
  } catch {
    /* sem log, tudo bem */
  }
};

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

/**
 * Cria (ou refaz) o atalho "Learngram" na área de trabalho, pelo mesmo script do README.
 * Só aceita pedidos da própria página do Learngram (mesma origem), para outro site
 * aberto no navegador não conseguir mexer na área de trabalho.
 */
function criarAtalho(req, res) {
  const origem = req.headers.origin;
  const permitidas = [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`, `http://[::1]:${PORT}`];
  if (!origem || !permitidas.includes(origem)) return json(res, 403, { ok: false, erro: 'origem não permitida' });
  if (process.platform !== 'win32') return json(res, 501, { ok: false, erro: 'só no Windows' });

  const script = join(HERE, '..', 'scripts', 'criar-atalho.ps1');
  execFile(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script],
    { windowsHide: true, timeout: 20_000, encoding: 'utf8' },
    (erro, saida, falha) => {
      if (erro) {
        log(`falha ao criar atalho: ${falha || erro.message}`);
        return json(res, 500, { ok: false, erro: 'Não deu para criar o atalho.' });
      }
      const caminho = String(saida).trim().split(/\r?\n/).pop();
      log(`atalho criado: ${caminho}`);
      json(res, 200, { ok: true, caminho });
    },
  );
}

function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/__learngram') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    return res.end('learngram-ok');
  }
  if (url.pathname === '/__learngram/atalho') {
    if (req.method !== 'POST') return json(res, 405, { ok: false });
    return criarAtalho(req, res);
  }

  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = normalize(join(ROOT, rel));
  // Com o separador no fim, uma pasta vizinha como "dist2" não passa por dentro de dist/.
  if (file !== ROOT && !file.startsWith(ROOT + sep)) {
    res.writeHead(403);
    return res.end();
  }

  // Rotas desconhecidas caem no index (o app usa #/rota, mas por garantia).
  const target = existsSync(file) && statSync(file).isFile() ? file : join(ROOT, 'index.html');
  if (!existsSync(target)) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('O Learngram ainda não foi gerado (pasta dist vazia). Rode "npm run build".');
  }

  const name = target.slice(ROOT.length).replace(/\\/g, '/');
  // Só os arquivos de assets/ têm hash no nome e podem ficar em cache para sempre.
  // O resto (index, service worker, manifest, logo e ícones) é sempre conferido de novo.
  const hashed = name.startsWith('/assets/');
  res.writeHead(200, {
    'Content-Type': TYPES[extname(target).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  createReadStream(target).pipe(res);
}

let listening = 0;
for (const host of ['127.0.0.1', '::1']) {
  const srv = createServer(handler);
  srv.on('error', (e) => {
    if (e.code === 'EADDRINUSE' && host === '127.0.0.1') {
      log(`porta ${PORT} já está em uso; saindo`);
      process.exit(0);
    }
    if (e.code !== 'EADDRNOTAVAIL' && e.code !== 'EAFNOSUPPORT') log(`erro em ${host}: ${e.message}`);
  });
  srv.listen(PORT, host, () => {
    listening++;
    log(`servindo ${ROOT} em http://${host.includes(':') ? `[${host}]` : host}:${PORT}`);
  });
}

process.on('uncaughtException', (e) => log(`erro: ${e.stack || e}`));
