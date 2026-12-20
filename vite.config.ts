import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';
import { gmBridgeToken } from './src/dev/bridge/tokenPlugin.ts';
import { devJsonImports } from './src/dev/jsonImportAttributes.ts';

const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf-8'),
) as { version: string };

export default defineConfig({
  base: '/bedian/',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    preact(),
    devJsonImports(),
    gmBridgeToken(fileURLToPath(new URL('./.gm-bridge-token', import.meta.url))),
  ],
  test: {
    coverage: {
      include: ['src/**/*.{ts,tsx}', 'scripts/**/*.mjs'],
      exclude: ['**/*.d.ts', 'src/main.tsx'],
      reporter: ['text'],
      thresholds: {
        autoUpdate: (value: number) => Math.floor(value),
        lines: 100,
        branches: 100,
        functions: 100,
        statements: 100,
      },
    },
    environment: 'jsdom',
    // Longer than the wait for a page that loads lazily (tests/setup.ts), which the first test of a file pays.
    testTimeout: 15_000,
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
