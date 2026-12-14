// Development only: plays the game master's turn on this machine. See "Playing the game master
// locally" in the README. Nothing here is imported by the app, and none of it is built.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { createServer, createServerModuleRunner } from 'vite';

/* v8 ignore start */
// Stryker disable all
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// The runner stays open: the SRD data is imported lazily, and `runnerImport` closes its runner once the file is in.
const server = await createServer({
  root,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
});
const runner = createServerModuleRunner(server.environments.ssr, { hmr: false });
const load = (file) => runner.import(path.join(root, file));
const module = await load('src/dev/bridge/bridge.ts');
const { createProcessRunner } = await load('src/dev/bridge/processRunner.ts');

try {
  const bridge = await module.startBridge({
    envText: readFileSync(path.join(root, '.env.bridge'), 'utf-8'),
    tokenFile: path.join(root, '.gm-bridge-token'),
    createClient,
    run: createProcessRunner('claude', module.BRIDGE_CALL_TIMEOUT_MS),
    fetch: (url, init) => fetch(url, init),
    randomBytes,
    now: Date.now,
    log: (code) => console.error(`gm: ${code}`),
  });
  console.log(`gm bridge on http://127.0.0.1:${bridge.port}, model ${bridge.env.model}`);
} catch (error) {
  console.error(`gm bridge: ${error instanceof Error ? error.message : 'could not start'}`);
  process.exit(1);
}
// Stryker restore all
/* v8 ignore stop */
