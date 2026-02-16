import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  esbuild: {
    tsconfigRaw: '{}',
  },
  resolve: {
    alias: {
      '@packages': path.resolve(__dirname, 'packages'),
      '@services': path.resolve(__dirname, 'services'),
    },
  },
  test: {
    include: [
      'packages/**/src/__tests__/**/*.test.ts',
      'services/**/src/__tests__/**/*.test.ts',
    ],
  },
});
