// Generated from src/server/board/barsHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import { sameBars } from '../../domain/board/tokenBars.ts';
import { parseBarsBody } from './boardBody.ts';
import { tokensFor } from './playerView.ts';
import type { BoardStore, CampaignRoles, WriteFailure } from './ports.ts';

export type BarsError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'not_your_token'
  | 'token_linked'
  | 'stale_version'
  | 'unavailable';

export type BarsReply =
  | { ok: true; version: number; tokens: BoardToken[] }
  | { ok: false; error: BarsError };

export type BarsHandlerDeps = {
  store: BoardStore;
  roles: CampaignRoles;
};

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'token_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<WriteFailure, BarsError>;

/**
 * Sets the bars of a token, for the game master of its campaign or the person who carries it. A player
 * asks only of the active board and only of a token they are shown; one that is not theirs is
 * `not_your_token`. A token with copies, or a copy, is not changed (`token_linked`): a difference between
 * the two would tell which is which. Asking for the bars it has writes nothing and keeps the version. The
 * answer holds the tokens as the person may read them: the bars of the others only where shown to the table.
 */
export function createBarsHandler({ store, roles }: BarsHandlerDeps) {
  return async (userId: string, body: unknown): Promise<BarsReply> => {
    const request = parseBarsBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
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
    if (role === 'player' && token.ownerId !== userId)
      return { ok: false, error: 'not_your_token' };
    if (token.copyOf !== null || board.tokens.some((other) => other.copyOf === token.id)) {
      return { ok: false, error: 'token_linked' };
    }
    if (sameBars(token.bars, request.bars)) {
      return { ok: true, version: board.version, tokens: tokensFor(role, board.tokens, userId) };
    }

    const saved = await store.setBars(board.id, token.id, request.bars, board.version);
    if (!saved.ok) return { ok: false, error: WRITE_ERRORS[saved.error] };
    const tokens = board.tokens.map((other) =>
      other.id === token.id ? { ...other, bars: request.bars } : other,
    );
    return { ok: true, version: saved.version, tokens: tokensFor(role, tokens, userId) };
  };
}
