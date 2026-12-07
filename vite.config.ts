import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

/**
 * Content-Security-Policy da versão gerada. A sessão do Telegram fica no localStorage, então
 * bloquear scripts de fora é a principal defesa contra XSS. Só entra no build: o servidor de
 * desenvolvimento do Vite injeta scripts inline que essa política barraria.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  // Mantine usa atributos style inline.
  "style-src 'self' 'unsafe-inline'",
  // Fotos dos canais vêm como data:, arquivos baixados sem service worker como blob:.
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  // GramJS fala com os servidores do Telegram por WebSocket.
  "connect-src 'self' wss://*.web.telegram.org https://*.web.telegram.org",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const csp = (): Plugin => ({
  name: 'learngram-csp',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
  ],
});

// Caminho relativo: o site funciona em qualquer pasta de qualquer hospedagem estática.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    csp(),
    nodePolyfills({
      include: ['buffer', 'os', 'util', 'path', 'events', 'stream', 'crypto', 'process'],
      globals: { Buffer: true, global: true, process: true },
    }),
  ],
  server: { port: 5174 },
  build: { chunkSizeWarningLimit: 4000 },
});
