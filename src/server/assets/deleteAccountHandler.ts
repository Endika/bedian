import type { AssetStore, ObjectStorage } from './ports';
import { keyPrefix } from './rules';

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
