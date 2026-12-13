import type { AssetStore, ObjectStorage } from './ports';
import { keyPrefix } from './rules';

export type DeleteAccountReply = { ok: true };

/**
 * Deletes the objects of the person and then their account, in that order: if the storage fails
 * the account stays and the request can be repeated, and the rows go with the account itself.
 */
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
