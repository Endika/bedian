// Generated from src/server/assets/purgeAssetsHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AssetStore, ObjectStorage } from './ports.ts';
import { keyPrefix } from './rules.ts';

export type PurgeReply = { ok: true };

/**
 * Deletes every object of the person, then their rows. Account deletion calls it first, so a
 * failure here stops the deletion instead of leaving files nobody can reach.
 */
export function createPurgeAssetsHandler({
  store,
  storage,
}: {
  store: AssetStore;
  storage: ObjectStorage;
}) {
  return async (userId: string): Promise<PurgeReply> => {
    await storage.removePrefix(keyPrefix(userId));
    await store.removeAllOf(userId);
    return { ok: true };
  };
}
