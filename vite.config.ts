import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/bedian/',
  plugins: [preact()],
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
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
