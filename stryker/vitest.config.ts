import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from '../vite.config';

const { projects: _, ...shared } = viteConfig.test ?? {};

// Only logic is mutated (scripts/mutation-targets.sh leaves src/ui out), so the page tests are left
// out too: each mutant then runs only the fast tests that can kill it.
export default defineConfig(() =>
  mergeConfig(
    { ...viteConfig, test: shared },
    {
      test: {
        environment: 'node',
        include: ['tests/**/*.test.ts'],
        testTimeout: 60_000,
        // Instrumented code runs several times slower, so timing budgets mean nothing here.
        env: { MUTATION_RUN: '1' },
        exclude: ['tests/ui/**', 'tests/index-html.test.ts', 'node_modules/**'],
      },
    },
  ),
);
