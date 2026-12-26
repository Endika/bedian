import { observing } from '../_runtime/observing.ts';
import { connect } from '../_runtime/project.ts';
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
import { createEndpoint } from '../_shared/src/server/endpoint.ts';

const project = connect('assets');

let r2: ReturnType<typeof readR2Env>;
try {
  r2 = readR2Env((name) => Deno.env.get(name));
} catch (error) {
  // These messages name a missing variable and carry no value.
  console.error(
    `assets: ${error instanceof Error ? error.message : 'the function is not configured'}`,
  );
  throw new Error('assets: the function is not configured');
}

const admin = project.admin<ServerAssetsApi>();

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
    allowedOrigin: project.allowedOrigin,
    onFault,
    maxBodyBytes: 4096,
    headers: { 'Cache-Control': 'no-store' },
    authenticate: project.authenticate,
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
