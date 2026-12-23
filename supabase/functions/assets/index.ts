import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { observing } from '../_runtime/observing.ts';
import type { AssetsRoute } from '../_shared/src/application/shared/functionRoutes.ts';
import { createR2ObjectStorage } from '../_shared/src/infrastructure/r2/r2ObjectStorage.ts';
import {
  createServerAssetStore,
  type ServerAssetsApi,
} from '../_shared/src/infrastructure/supabase/serverAssetStore.ts';
import { createConfirmUploadHandler } from '../_shared/src/server/assets/confirmUploadHandler.ts';
import { createDeleteAccountHandler } from '../_shared/src/server/assets/deleteAccountHandler.ts';
import { readR2Env } from '../_shared/src/server/assets/env.ts';
import { runStorageCheck } from '../_shared/src/server/assets/probe.ts';
import { createSignUrlsHandler } from '../_shared/src/server/assets/signUrlsHandler.ts';
import { createTidyHandler } from '../_shared/src/server/assets/tidyHandler.ts';
import { createUploadUrlHandler } from '../_shared/src/server/assets/uploadUrlHandler.ts';
import { createAuthenticator } from '../_shared/src/server/auth.ts';
import { createEndpoint } from '../_shared/src/server/endpoint.ts';
import { readFunctionEnv } from '../_shared/src/server/env.ts';

let env: ReturnType<typeof readFunctionEnv>;
let r2: ReturnType<typeof readR2Env>;
try {
  env = readFunctionEnv((name) => Deno.env.get(name));
  r2 = readR2Env((name) => Deno.env.get(name));
} catch (error) {
  // These messages name a missing variable and carry no value.
  console.error(
    `assets: ${error instanceof Error ? error.message : 'the function is not configured'}`,
  );
  throw new Error('assets: the function is not configured');
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
// The structural check of supabase-js's generic query builder is too deep, as in the web client.
const admin = createClient(env.url, env.serviceRoleKey, noSession) as unknown as ServerAssetsApi;

const store = createServerAssetStore(admin);
const storage = createR2ObjectStorage(
  r2,
  (url, init) => fetch(url, init),
  () => new Date(),
);
const now = () => new Date();

// Once per instance, off the request path: it only logs, so it can never change an answer.
void runStorageCheck(() => storage.probe(), console.error);

const { onFault } = observing('assets');

Deno.serve(
  createEndpoint<AssetsRoute>({
    allowedOrigin: env.allowedOrigin,
    onFault,
    maxBodyBytes: 4096,
    headers: { 'Cache-Control': 'no-store' },
    authenticate: (jwt) =>
      createAuthenticator(
        createClient(env.url, env.anonKey, {
          ...noSession,
          global: { headers: { Authorization: `Bearer ${jwt}` } },
        }).auth,
      )(jwt),
    handlers: {
      'upload-url': createUploadUrlHandler({
        store,
        storage,
        now,
        newId: () => crypto.randomUUID(),
      }),
      'confirm-upload': createConfirmUploadHandler({ store, storage }),
      sign: createSignUrlsHandler({ store, storage, now }),
      tidy: createTidyHandler({ store, storage }),
      'delete-account': createDeleteAccountHandler({ store, storage }),
    },
  }),
);
