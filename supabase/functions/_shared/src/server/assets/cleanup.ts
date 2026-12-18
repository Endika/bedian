// Generated from src/server/assets/cleanup.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AssetStore, ObjectStorage, ServerClock } from './ports.ts';
import { PENDING_TTL_MS, UNUSED_GRACE_MS } from './rules.ts';

/** Forgets the person's uploads that were never confirmed in time: the object first, then its row. */
export async function cleanStalePending(
  { store, storage, now }: { store: AssetStore; storage: ObjectStorage; now: ServerClock },
  ownerId: string,
): Promise<void> {
  const stale = await store.stalePending(ownerId, new Date(now().getTime() - PENDING_TTL_MS));
  for (const asset of stale) {
    await storage.remove(asset.key);
    await store.remove(asset.id);
  }
}

/** Forgets the person's files that no map, board or character uses any more, once they are old enough. */
export async function forgetUnused(
  { store, storage, now }: { store: AssetStore; storage: ObjectStorage; now: ServerClock },
  ownerId: string,
): Promise<void> {
  const unused = await store.unused(ownerId, new Date(now().getTime() - UNUSED_GRACE_MS));
  for (const asset of unused) {
    await storage.remove(asset.key);
    await store.remove(asset.id);
  }
}
