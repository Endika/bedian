// Generated from src/server/assets/tidyHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { parseIdsBody } from './body.ts';
import { forgetDropped } from './cleanup.ts';
import type { AssetStore, ObjectStorage } from './ports.ts';

export type TidyError = 'invalid_request';

export type TidyReply = { ok: true } | { ok: false; error: TidyError };

/** Ownership and use are checked here, never taken from the body. */
export function createTidyHandler(deps: { store: AssetStore; storage: ObjectStorage }) {
  return async (userId: string, body: unknown): Promise<TidyReply> => {
    const ids = parseIdsBody(body);
    if (!ids) return { ok: false, error: 'invalid_request' };
    await forgetDropped(deps, userId, ids);
    return { ok: true };
  };
}
