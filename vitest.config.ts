import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/**/src/**/*.test.ts', 'client/src/**/*.test.ts'],
    environment: 'node',
    environmentMatchGlobs: [['client/src/**', 'happy-dom']],
    testTimeout: 15000,
    hookTimeout: 15000,
  },
  resolve: {
    alias: {
      '@grail-bot/core': path.resolve(__dirname, 'packages/core/src/index.ts'),
      '@grail-bot/monitor': path.resolve(__dirname, 'packages/monitor/src/index.ts'),
      '@grail-bot/vault': path.resolve(__dirname, 'packages/vault/src/index.ts'),
      '@grail-bot/orchestrator': path.resolve(__dirname, 'packages/orchestrator/src/index.ts'),
      '@grail-bot/sites-mock': path.resolve(__dirname, 'packages/sites-mock/src/index.ts'),
      '@grail-bot/sites-shopify': path.resolve(__dirname, 'packages/sites-shopify/src/index.ts'),
      '@': path.resolve(__dirname, 'client/src'),
    },
  },
});