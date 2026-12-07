/**
 * O que o atalho da área de trabalho executa:
 * 1. se o código mudou desde a última versão gerada, gera de novo (dist/);
 * 2. liga o servidor local escondido, se ainda não estiver ligado;
 * 3. abre o Learngram numa janela própria do Edge (modo aplicativo).
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = join(HERE, '..');
const PORT = Number(process.env.LEARNGRAM_PORT || 5174);
const APP_URL = `http://localhost:${PORT}/`;
const LOG = join(HERE, 'servidor.log');

const log = (msg) => {
  try {
    appendFileSync(LOG, `[${new Date().toISOString()}] atalho: ${msg}\n`);
  } catch {
    /* ok */
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function serverUp() {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/__learngram`, { signal: AbortSignal.timeout(800) });
    return r.ok;
  } catch {
    return false;
  }
}

function newestMtime(dir) {
  let newest = 0;
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name);
    newest = Math.max(newest, name.isDirectory() ? newestMtime(p) : statSync(p).mtimeMs);
  }
  return newest;
}

function buildIfNeeded() {
  const index = join(APP, 'dist', 'index.html');
  const built = existsSync(index) ? statSync(index).mtimeMs : 0;
  const sources = Math.max(
    newestMtime(join(APP, 'src')),
    newestMtime(join(APP, 'public')),
    statSync(join(APP, 'index.html')).mtimeMs,
  );
  if (built && built >= sources) return;
  log('código mudou, gerando nova versão');
  const r = spawnSync(process.execPath, [join(APP, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'], {
    cwd: APP,
    windowsHide: true,
    encoding: 'utf8',
  });
  if (r.status !== 0) log(`falha ao gerar: ${r.stderr || r.stdout}`);
}

function findEdge() {
  const candidates = [
    join(
      process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
      'Microsoft',
      'Edge',
      'Application',
      'msedge.exe',
    ),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ];
  return candidates.find((p) => existsSync(p));
}

if (!(await serverUp())) {
  buildIfNeeded();
  spawn(process.execPath, [join(HERE, 'servidor.mjs')], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  }).unref();
  for (let i = 0; i < 60 && !(await serverUp()); i++) await sleep(100);
}

const browser = findEdge();
if (browser) {
  spawn(browser, [`--app=${APP_URL}`, '--start-maximized'], { detached: true, stdio: 'ignore' }).unref();
} else {
  // Sem Edge/Chrome: abre no navegador padrão.
  spawn('cmd', ['/c', 'start', '', APP_URL], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}
