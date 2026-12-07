import { defineConfig } from 'vitest/config';

// Separado do vite.config.ts: os testes cobrem lógica pura e não precisam dos polyfills do GramJS.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
