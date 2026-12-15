// Generated from src/server/board/removeCopiesHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { parseRemoveCopiesBody } from './boardBody.ts';
import { loadBoardForGm } from './gmBoard.ts';
import type { BoardStore, CampaignRoles, WriteFailure } from './ports.ts';
import { observe } from './sight.ts';

export type RemoveCopiesError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'stale_version'
  | 'unavailable';

export type RemoveCopiesReply =
  | { ok: true; version: number; tokens: BoardToken[] }
  | { ok: false; error: RemoveCopiesError };

export type RemoveCopiesHandlerDeps = {
  store: BoardStore;
  roles: CampaignRoles;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
};

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'token_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<WriteFailure, RemoveCopiesError>;

/**
 * Takes the illusory copies off a board for the game master of its campaign, all at once and in one
 * write. With `tokenId`, the copies of that token, whether it is the original or one of its copies;
 * without it, every copy of the board. The original stays. A token with no copies, or none at all,
 * is `token_not_found`.
 */
export function createRemoveCopiesHandler({ store, roles, visionFor }: RemoveCopiesHandlerDeps) {
  return async (userId: string, body: unknown): Promise<RemoveCopiesReply> => {
    const request = parseRemoveCopiesBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const loaded = await loadBoardForGm(store, roles, userId, request.boardId, request.version);
    if (!loaded.ok) return loaded;
    const { board } = loaded;
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };

    const named = board.tokens.find((token) => token.id === request.tokenId);
    if (request.tokenId !== null && !named) return { ok: false, error: 'token_not_found' };
    const original = named ? (named.copyOf ?? named.id) : null;
    const copies = board.tokens.filter(
      (token) => token.copyOf !== null && (original === null || token.copyOf === original),
    );
    if (copies.length === 0) return { ok: false, error: 'token_not_found' };

    const going = new Set(copies.map(({ id }) => id));
    const { tokens, sight } = observe(
      board.map,
      board.tokens.filter(({ id }) => !going.has(id)),
      vision,
    );
    const saved = await store.removeTokens(board.id, [...going], board.version, sight);
    return saved.ok
      ? { ok: true, version: saved.version, tokens }
      : { ok: false, error: WRITE_ERRORS[saved.error] };
  };
}
