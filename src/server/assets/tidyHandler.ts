import { parseIdsBody } from './body';
import { forgetDropped } from './cleanup';
import type { AssetStore, ObjectStorage } from './ports';

export type TidyError = 'invalid_request';

export type TidyReply = { ok: true } | { ok: false; error: TidyError };

/**
 * Forgets the files the person says they have just stopped using. The ownership and the use are checked here,
 * never taken from the body: naming a file of someone else, or one that is still used, does nothing.
 */
export function createTidyHandler(deps: { store: AssetStore; storage: ObjectStorage }) {
  return async (userId: string, body: unknown): Promise<TidyReply> => {
    const ids = parseIdsBody(body);
    if (!ids) return { ok: false, error: 'invalid_request' };
    await forgetDropped(deps, userId, ids);
    return { ok: true };
  };
}
