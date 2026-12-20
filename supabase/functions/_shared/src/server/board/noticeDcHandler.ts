// Generated from src/server/board/noticeDcHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { hidingDc } from '../../domain/board/secrets/hidingCreatures.ts';
import { parseNoticeDcBody } from './boardBody.ts';
import { loadBoardForGm } from './gmBoard.ts';
import type { NoticeDeps } from './moveHandler.ts';
import { tokensFor } from './playerView.ts';
import type { BoardStore, CampaignRoles, WriteFailure } from './ports.ts';

export type NoticeDcError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'stale_version'
  | 'unavailable';

export type NoticeDcReply =
  | { ok: true; version: number; tokens: BoardToken[] }
  | { ok: false; error: NoticeDcError };

export type NoticeDcHandlerDeps = NoticeDeps & {
  store: BoardStore;
  roles: CampaignRoles;
};

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'token_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<WriteFailure, NoticeDcError>;

/**
 * Sets how hard it is for the party to notice a token while it hides, for the game master of its campaign, or takes it
 * away with null: a hidden token with none is never noticed. With `'stealth'` the difficulty is the one the Stealth of the
 * creature makes (`hidingDc`); a sheet that cannot be read, or a profile the server does not know, is `unavailable`, and
 * nothing is guessed. A token of the party is never hidden, so it has none (`invalid_request`). What the characters had
 * noticed of the token is forgotten with the write, and asking for the difficulty it has writes nothing and keeps the version.
 */
export function createNoticeDcHandler({
  store,
  roles,
  perceptionFor,
  skills,
}: NoticeDcHandlerDeps) {
  return async (userId: string, body: unknown): Promise<NoticeDcReply> => {
    const request = parseNoticeDcBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const loaded = await loadBoardForGm(store, roles, userId, request.boardId, request.version);
    if (!loaded.ok) return loaded;
    const { board } = loaded;
    const token = board.tokens.find((candidate) => candidate.id === request.tokenId);
    if (!token) return { ok: false, error: 'token_not_found' };
    if (token.side === 'party') return { ok: false, error: 'invalid_request' };

    let dc: number | null;
    if (request.dc === 'stealth') {
      const perception = perceptionFor(board.profileId);
      if (!perception) return { ok: false, error: 'unavailable' };
      const bonuses = await skills.of(board.profileId, token).catch(() => null);
      if (bonuses === null) return { ok: false, error: 'unavailable' };
      dc = hidingDc(perception, bonuses);
    } else {
      dc = request.dc;
    }
    if (dc === token.noticeDc) {
      return { ok: true, version: board.version, tokens: tokensFor('gm', board.tokens, userId) };
    }
    const saved = await store.setNoticeDc(board.id, token.id, dc, board.version);
    if (!saved.ok) return { ok: false, error: WRITE_ERRORS[saved.error] };
    const tokens = board.tokens.map((other) =>
      other.id === token.id ? { ...other, noticeDc: dc } : other,
    );
    return { ok: true, version: saved.version, tokens: tokensFor('gm', tokens, userId) };
  };
}
