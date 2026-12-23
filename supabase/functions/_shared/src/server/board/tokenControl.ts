// Generated from src/server/board/tokenControl.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import type { BoardRole } from './playerView.ts';
import type { BoardStore, CampaignRoles, LoadedBoard, WriteFailure } from './ports.ts';

export type ControlError =
  'board_not_found' | 'token_not_found' | 'not_your_token' | 'token_linked' | 'stale_version';

export type Controlled =
  | { ok: true; board: LoadedBoard; role: BoardRole; token: BoardToken }
  | { ok: false; error: ControlError };

/** What a write to a token that did not happen is told as. */
export const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'token_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<WriteFailure, ControlError | 'unavailable'>;

/** What a write to a board that did not happen is told as. */
export const BOARD_WRITE_ERRORS = { ...WRITE_ERRORS, not_found: 'board_not_found' } as const;

type Request = { boardId: string; tokenId: string; version: number };
type Deps = { store: Pick<BoardStore, 'load'>; roles: CampaignRoles };

/** The token a person asks for on a board that is still as they saw it. A player asks only of the active board and only of a token they are shown. */
export async function shownToken(
  { store, roles }: Deps,
  userId: string,
  request: Request,
): Promise<
  | { ok: true; board: LoadedBoard; role: BoardRole; token: BoardToken }
  | { ok: false; error: 'board_not_found' | 'stale_version' | 'token_not_found' }
> {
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
  return { ok: true, board, role, token };
}

/**
 * The token that a person may change the look of: the game master's of its campaign, or the one they
 * carry. One that a player is shown and is not theirs is `not_your_token`. A token with copies, or a copy, is
 * `token_linked`: a difference between the two would tell which is which.
 */
export async function controlledToken(
  deps: Deps,
  userId: string,
  request: Request,
): Promise<Controlled> {
  const shown = await shownToken(deps, userId, request);
  if (!shown.ok) return shown;
  const { board, role, token } = shown;
  if (role === 'player' && token.ownerId !== userId) return { ok: false, error: 'not_your_token' };
  if (token.copyOf !== null || board.tokens.some((other) => other.copyOf === token.id)) {
    return { ok: false, error: 'token_linked' };
  }
  return shown;
}
