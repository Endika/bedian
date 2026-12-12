import type { AssetError, AssetGateway } from '../../src/application/assets/AssetGateway';
import { createConfirmUploadHandler } from '../../src/server/assets/confirmUploadHandler';
import { createPurgeAssetsHandler } from '../../src/server/assets/purgeAssetsHandler';
import { createSignUrlsHandler } from '../../src/server/assets/signUrlsHandler';
import { createUploadUrlHandler } from '../../src/server/assets/uploadUrlHandler';
import {
  createFakeAssetStore,
  createFakeObjectStorage,
  type FakeAssetStore,
  type FakeObjectStorage,
} from './fakeAssets';

export type FakeAssetGatewayStore = {
  /** The gateway as one person sees it: the same handlers the function runs, over in-memory fakes. */
  as(userId: string): AssetGateway;
  store: FakeAssetStore;
  storage: FakeObjectStorage;
  /** Puts the file in the bucket as if the browser had sent it with the `PUT`. */
  upload(userId: string, assetId: string, bytes: Uint8Array, type: string): void;
};

const NOW = new Date('2026-12-21T10:30:00.000Z');

const toError = (error: string): AssetError =>
  error === 'unavailable' ? 'unknown' : (error as AssetError);

export function createFakeAssetGatewayStore(): FakeAssetGatewayStore {
  const store = createFakeAssetStore();
  const storage = createFakeObjectStorage();
  let counter = 0;
  const now = () => NOW;
  const newId = () => {
    counter += 1;
    return `b0000000-0000-4000-8000-${String(counter).padStart(12, '0')}`;
  };
  const upload = createUploadUrlHandler({ store, storage, now, newId });
  const confirm = createConfirmUploadHandler({ store, storage });
  const sign = createSignUrlsHandler({ store, storage, now });
  const purge = createPurgeAssetsHandler({ store, storage });

  return {
    store,
    storage,
    upload: (userId, assetId, bytes, type) =>
      storage.put(`u/${userId}/${assetId}.${type === 'image/jpeg' ? 'jpg' : 'webp'}`, bytes, type),
    as: (userId) => ({
      async requestUpload(request) {
        const reply = await upload(userId, request);
        if (!reply.ok) return { ok: false, error: toError(reply.error) };
        return {
          ok: true,
          value: { assetId: reply.assetId, url: reply.url, headers: reply.headers },
        };
      },
      async confirmUpload(assetId) {
        const reply = await confirm(userId, { assetId });
        return reply.ok
          ? { ok: true, value: reply.asset }
          : { ok: false, error: toError(reply.error) };
      },
      async signUrls(assetIds) {
        const reply = await sign(userId, { assetIds });
        if (!reply.ok) return { ok: false, error: toError(reply.error) };
        return { ok: true, value: { urls: reply.urls, expiresAt: reply.expiresAt } };
      },
      async purgeMine() {
        await purge(userId);
        return { ok: true, value: null };
      },
      async exportMine() {
        return {
          ok: true,
          value: store.rows
            .filter((row) => row.owner_id === userId)
            .map((row) => ({
              id: row.id,
              kind: row.kind,
              bytes: row.bytes,
              width: row.width,
              height: row.height,
              status: row.status,
              createdAt: row.created_at,
            })),
        };
      },
    }),
  };
}
