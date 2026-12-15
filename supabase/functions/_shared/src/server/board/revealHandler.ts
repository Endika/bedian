// Generated from src/server/board/revealHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { parseRemoveBody } from './boardBody.ts';
import { loadBoardForGm } from './gmBoard.ts';
import type { BoardStore, CampaignRoles, WriteFailure } from './ports.ts';
import { observe } from './sight.ts';

export type RevealError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'stale_version'
  | 'unavailable';

export type RevealReply =
  | { ok: true; version: number; tokens: BoardToken[] }
  | { ok: false; error: RevealError };

export type RevealHandlerDeps = {
  store: BoardStore;
  roles: CampaignRoles;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
};

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'token_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<WriteFailure, RevealError>;

/**
 * Uncovers a disguised token for the game master of its campaign: from then on the group is shown its
 * truth and the server keeps no secret of it. A token with no disguise has nothing to uncover
 * (`invalid_request`). The sight of the party is worked out again with the token as it is.
 */
export function createRevealHandler({ store, roles, visionFor }: RevealHandlerDeps) {
  return async (userId: string, body: unknown): Promise<RevealReply> => {
    const request = parseRemoveBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const loaded = await loadBoardForGm(store, roles, userId, request.boardId, request.version);
    if (!loaded.ok) return loaded;
    const { board } = loaded;
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };
    const current = board.tokens.find((token) => token.id === request.tokenId);
    if (!current) return { ok: false, error: 'token_not_found' };
    if (current.cover === null) return { ok: false, error: 'invalid_request' };

    const revealed: BoardToken = { ...current, cover: null };
    const { tokens, sight } = observe(
      board.map,
      board.tokens.map((token) => (token.id === revealed.id ? revealed : token)),
      vision,
    );
    const saved = await store.coverToken(board.id, revealed, board.version, sight);
    return saved.ok
      ? { ok: true, version: saved.version, tokens }
      : { ok: false, error: WRITE_ERRORS[saved.error] };
  };
}
