// Generated from src/server/board/barsHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { sameBars } from '../../domain/board/tokenBars.ts';
import { parseBarsBody } from './boardBody.ts';
import { tokensFor } from './playerView.ts';
import type { BoardReader, CampaignRoles, TokenWriter } from './ports.ts';
import { type ControlError, controlledToken, WRITE_ERRORS } from './tokenControl.ts';

export type BarsError = ControlError | 'invalid_request' | 'unavailable';

export type BarsReply =
  { ok: true; version: number; tokens: BoardToken[] } | { ok: false; error: BarsError };

export type BarsHandlerDeps = {
  store: BoardReader & TokenWriter;
  roles: CampaignRoles;
};

/**
 * Sets the bars of a token, for the game master of its campaign or the person who carries it (see
 * `controlledToken` for who may ask). Asking for the bars it has writes nothing and keeps the version. The
 * answer holds the tokens as the person may read them: the bars of the others only where shown to the table.
 */
export function createBarsHandler({ store, roles }: BarsHandlerDeps) {
  return async (userId: string, body: unknown): Promise<BarsReply> => {
    const request = parseBarsBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const found = await controlledToken({ store, roles }, userId, request);
    if (!found.ok) return found;
    const { board, role, token } = found;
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
