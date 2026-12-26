// Generated from src/server/assets/cleanup.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AssetStore, ObjectStorage, ServerClock } from './ports.ts';
import { PENDING_TTL_MS, UNUSED_GRACE_MS } from './rules.ts';

/** The object goes first, then its row. */
export async function cleanStalePending(
  { store, storage, now }: { store: AssetStore; storage: ObjectStorage; now: ServerClock },
  ownerId: string,
): Promise<void> {
  const stale = await store.stalePending(ownerId, new Date(now().getTime() - PENDING_TTL_MS));
  await forget({ store, storage }, stale);
}

export async function forgetUnused(
  { store, storage, now }: { store: AssetStore; storage: ObjectStorage; now: ServerClock },
  ownerId: string,
): Promise<void> {
  const unused = await store.unused(ownerId, new Date(now().getTime() - UNUSED_GRACE_MS));
  await forget({ store, storage }, unused);
}

/** No grace period: the person just took them off a map or character. */
export async function forgetDropped(
  { store, storage }: { store: AssetStore; storage: ObjectStorage },
  ownerId: string,
  ids: readonly string[],
): Promise<void> {
  await forget({ store, storage }, await store.unusedAmong(ownerId, ids));
}

async function forget(
  { store, storage }: { store: AssetStore; storage: ObjectStorage },
  assets: readonly { id: string; key: string }[],
): Promise<void> {
  for (const asset of assets) {
    await storage.remove(asset.key);
    await store.remove(asset.id);
  }
}
