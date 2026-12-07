/**
 * `npm run demo`: o Learngram com cursos de exemplo, sem conta do Telegram.
 * Troca src/lib/telegram.ts por scripts/demo/telegram.ts e já entra "conectado".
 * Roda em outra porta (5175), então não mistura com os seus dados reais.
 */
import { defineConfig, mergeConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import base from './vite.config';

const real = fileURLToPath(new URL('./src/lib/telegram.ts', import.meta.url)).replace(/\\/g, '/');
const mock = fileURLToPath(new URL('./scripts/demo/telegram.ts', import.meta.url));

const now = Date.now();
const day = 86_400_000;
const seed = {
  state: {
    nome: 'Ana',
    apiId: 1,
    apiHash: 'demo',
    session: 'demo',
    me: { name: 'Ana Souza', username: 'anasouza' },
    courses: [
      {
        id: '1001',
        kind: 'channel',
        title: 'Python do Zero ao Avançado',
        noforwards: false,
        addedAt: now - 9 * day,
        order: 'postagem',
        nameSource: 'legenda',
        sections: true,
        stats: { lessons: 12, files: 6 },
      },
      {
        id: '1002',
        kind: 'channel',
        title: 'Design de Interfaces na Prática',
        noforwards: false,
        addedAt: now - 5 * day,
        order: 'postagem',
        nameSource: 'legenda',
        sections: true,
        stats: { lessons: 6, files: 2 },
      },
      {
        id: '1003',
        kind: 'channel',
        title: 'Inglês para Programadores',
        noforwards: true,
        addedAt: now - 2 * day,
        order: 'postagem',
        nameSource: 'legenda',
        sections: true,
        stats: { lessons: 5, files: 1 },
      },
    ],
    progress: {
      '1001': {
        done: { 2: true, 3: true, 5: true, 6: true, 9: true },
        pos: { 10: 312 },
        last: 10,
        lastAt: now - 3_600_000,
      },
      '1002': { done: { 2: true, 3: true }, pos: {}, last: 4, lastAt: now - 2 * day },
      '1003': { done: {}, pos: {} },
    },
    speed: 1,
    autoplay: true,
  },
  version: 1,
};

const demo: Plugin = {
  name: 'learngram-demo',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!importer || !/telegram$/.test(source)) return null;
    const r = await this.resolve(source, importer, { ...options, skipSelf: true });
    if (r && r.id.replace(/\\/g, '/') === real) return mock;
    return null;
  },
  transformIndexHtml(html) {
    const script = `<script>if(!localStorage.getItem('learngram'))localStorage.setItem('learngram',${JSON.stringify(JSON.stringify(seed))});</script>`;
    return html.replace('<title>Learngram</title>', '<title>Learngram (demonstração)</title>' + script);
  },
};

export default mergeConfig(
  base,
  defineConfig({
    plugins: [demo],
    server: { port: 5175, strictPort: true },
  }),
);
