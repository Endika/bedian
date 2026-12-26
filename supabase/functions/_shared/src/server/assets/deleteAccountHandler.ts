// Generated from src/server/assets/deleteAccountHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AssetStore, ObjectStorage } from './ports.ts';
import { keyPrefix } from './rules.ts';

export type DeleteAccountReply = { ok: true };

/** Objects first: if storage fails, the account stays and the request can be repeated. */
export function createDeleteAccountHandler({
  store,
  storage,
}: {
  store: AssetStore;
  storage: ObjectStorage;
}) {
  return async (userId: string): Promise<DeleteAccountReply> => {
    await storage.removePrefix(keyPrefix(userId));
    await store.deleteAccount(userId);
    return { ok: true };
  };
}
