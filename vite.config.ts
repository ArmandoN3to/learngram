import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

// Caminho relativo: o site funciona em qualquer pasta de qualquer hospedagem estática.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    nodePolyfills({
      include: ['buffer', 'os', 'util', 'path', 'events', 'stream', 'crypto', 'process'],
      globals: { Buffer: true, global: true, process: true },
    }),
  ],
  server: { port: 5174 },
  build: { chunkSizeWarningLimit: 4000 },
});
