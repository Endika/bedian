import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from '../vite.config';

export default defineConfig(() => mergeConfig(viteConfig, { test: { testTimeout: 60_000 } }));
