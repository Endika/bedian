// Generated from src/server/board/borderHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { parseBorderBody } from './boardBody.ts';
import { tokensFor } from './playerView.ts';
import type { BoardReader, CampaignRoles, TokenWriter } from './ports.ts';
import { type ControlError, controlledToken, WRITE_ERRORS } from './tokenControl.ts';

export type BorderError = ControlError | 'invalid_request' | 'unavailable';

export type BorderReply =
  { ok: true; version: number; tokens: BoardToken[] } | { ok: false; error: BorderError };

export type BorderHandlerDeps = {
  store: BoardReader & TokenWriter;
  roles: CampaignRoles;
};

/**
 * Sets the border colour of a token, or takes it away with null so that it wears the colour of its side, for the
 * game master of its campaign or the person who carries it (see `controlledToken` for who may ask). Asking for the
 * colour it has writes nothing and keeps the version.
 */
export function createBorderHandler({ store, roles }: BorderHandlerDeps) {
  return async (userId: string, body: unknown): Promise<BorderReply> => {
    const request = parseBorderBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const found = await controlledToken({ store, roles }, userId, request);
    if (!found.ok) return found;
    const { board, role, token } = found;
    if (token.borderColor === request.color) {
      return { ok: true, version: board.version, tokens: tokensFor(role, board.tokens, userId) };
    }

    const saved = await store.setBorder(board.id, token.id, request.color, board.version);
    if (!saved.ok) return { ok: false, error: WRITE_ERRORS[saved.error] };
    const tokens = board.tokens.map((other) =>
      other.id === token.id ? { ...other, borderColor: request.color } : other,
    );
    return { ok: true, version: saved.version, tokens: tokensFor(role, tokens, userId) };
  };
}
