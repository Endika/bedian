// Generated from src/server/board/tokenControl.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import type { BoardRole } from './playerView.ts';
import type { BoardStore, CampaignRoles, LoadedBoard, WriteFailure } from './ports.ts';

export type ControlError =
  | 'board_not_found'
  | 'token_not_found'
  | 'not_your_token'
  | 'token_linked'
  | 'stale_version';

export type Controlled =
  | { ok: true; board: LoadedBoard; role: BoardRole; token: BoardToken }
  | { ok: false; error: ControlError };

/** What a write that did not happen is told as. */
export const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'token_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<WriteFailure, ControlError | 'unavailable'>;

/**
 * The token that a person may change the look of: the game master's of its campaign, or the one they
 * carry. A player asks only of the active board and only of a token they are shown; one that is not theirs is
 * `not_your_token`. A token with copies, or a copy, is `token_linked`: a difference between the two would tell
 * which is which.
 */
export async function controlledToken(
  { store, roles }: { store: BoardStore; roles: CampaignRoles },
  userId: string,
  request: { boardId: string; tokenId: string; version: number },
): Promise<Controlled> {
  const board = await store.load(request.boardId);
  const role = board ? await roles.roleOf(board.campaignId, userId) : null;
  if (!board || !role || (role === 'player' && !board.active)) {
    return { ok: false, error: 'board_not_found' };
  }
  if (board.version !== request.version) return { ok: false, error: 'stale_version' };

  const token = board.tokens.find((candidate) => candidate.id === request.tokenId);
  if (!token || (role === 'player' && !isShownToPlayers(token))) {
    return { ok: false, error: 'token_not_found' };
  }
  if (role === 'player' && token.ownerId !== userId) return { ok: false, error: 'not_your_token' };
  if (token.copyOf !== null || board.tokens.some((other) => other.copyOf === token.id)) {
    return { ok: false, error: 'token_linked' };
  }
  return { ok: true, board, role, token };
}
