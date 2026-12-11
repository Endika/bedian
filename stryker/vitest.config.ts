import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from '../vite.config';

// Only logic is mutated (scripts/mutation-targets.sh leaves src/ui out), so the page tests are left
// out too: each mutant then runs only the fast tests that can kill it.
export default defineConfig(() =>
  mergeConfig(viteConfig, {
    test: {
      testTimeout: 60_000,
      exclude: ['tests/ui/**', 'tests/index-html.test.ts', 'node_modules/**'],
    },
  }),
);
