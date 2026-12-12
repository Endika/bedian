// Generated from src/server/assets/signUrlsHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { parseSignBody } from './body.ts';
import type { AssetStore, ObjectStorage, ServerClock } from './ports.ts';

export type SignError = 'invalid_request';

export type SignReply =
  | {
      ok: true;
      /** One URL for each file the person may see; the others are not mentioned. */
      urls: Record<string, string>;
      expiresAt: string;
    }
  | { ok: false; error: SignError };

const HOUR_MS = 60 * 60 * 1000;
/** Signed from the start of the hour for two hours: at any moment of the hour at least one is left. */
const LIFETIME_SECONDS = 2 * 60 * 60;

/**
 * Signs the reads of the files the person may see. The date of the signature is the start of the
 * hour, so the URL of a file is the same all that hour and the browser can keep it in its cache.
 */
export function createSignUrlsHandler({
  store,
  storage,
  now,
}: {
  store: AssetStore;
  storage: ObjectStorage;
  now: ServerClock;
}) {
  return async (userId: string, body: unknown): Promise<SignReply> => {
    const ids = parseSignBody(body);
    if (!ids) return { ok: false, error: 'invalid_request' };
    const signedAt = new Date(Math.floor(now().getTime() / HOUR_MS) * HOUR_MS);
    const allowed = await store.visible(userId, ids);
    const urls: Record<string, string> = {};
    for (const { id, key } of allowed) {
      urls[id] = await storage.presignGet(key, signedAt, LIFETIME_SECONDS);
    }
    return {
      ok: true,
      urls,
      expiresAt: new Date(signedAt.getTime() + LIFETIME_SECONDS * 1000).toISOString(),
    };
  };
}
