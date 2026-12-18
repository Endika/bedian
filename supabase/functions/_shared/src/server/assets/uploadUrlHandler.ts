// Generated from src/server/assets/uploadUrlHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { parseUploadBody } from './body.ts';
import { cleanStalePending, forgetUnused } from './cleanup.ts';
import type { AssetStore, ObjectStorage, ServerClock } from './ports.ts';
import {
  CACHE_CONTROL,
  keyFor,
  MAX_FILES,
  MAX_TOTAL_BYTES,
  type StoredType,
  UPLOAD_TTL_SECONDS,
} from './rules.ts';

export type UploadUrlError =
  | 'invalid_request'
  | 'unsupported_type'
  | 'too_large'
  | 'quota_exceeded'
  | 'unavailable';

export type UploadUrlReply =
  | {
      ok: true;
      assetId: string;
      url: string;
      /** The headers the `PUT` must carry, besides the length the browser sets itself. */
      headers: { 'Content-Type': StoredType; 'Cache-Control': string };
    }
  | { ok: false; error: UploadUrlError };

export type UploadUrlDeps = {
  store: AssetStore;
  storage: ObjectStorage;
  now: ServerClock;
  newId: () => string;
};

/**
 * Reserves a place for one file of the person and gives the URL to upload it to. The server
 * decides the key and the limits; the body only says what kind of file it wants to send.
 */
export function createUploadUrlHandler(deps: UploadUrlDeps) {
  const { store, storage, now, newId } = deps;
  return async (userId: string, body: unknown): Promise<UploadUrlReply> => {
    const parsed = parseUploadBody(body);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const { kind, type, bytes, width, height } = parsed.request;

    await cleanStalePending(deps, userId);
    await forgetUnused(deps, userId);
    const usage = await store.usage(userId);
    if (usage.files >= MAX_FILES || usage.bytes + bytes > MAX_TOTAL_BYTES) {
      return { ok: false, error: 'quota_exceeded' };
    }

    const id = newId();
    const key = keyFor(userId, id, type);
    const saved = await store.insertPending({
      id,
      owner_id: userId,
      key,
      kind,
      bytes,
      width,
      height,
    });
    if (!saved.ok) {
      return { ok: false, error: saved.error === 'quota' ? 'quota_exceeded' : 'unavailable' };
    }
    const url = await storage.presignPut(
      key,
      { type, bytes, cacheControl: CACHE_CONTROL },
      UPLOAD_TTL_SECONDS,
      now(),
    );
    return {
      ok: true,
      assetId: id,
      url,
      headers: { 'Content-Type': type, 'Cache-Control': CACHE_CONTROL },
    };
  };
}
