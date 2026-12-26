import type { BoardToken } from '../../domain/board/BoardToken';
import { hidingDc } from '../../domain/board/secrets/hidingCreatures';
import { loadBoardForGm } from './boardAccess';
import { parseNoticeDcBody } from './boardBody';
import type { NoticeDeps } from './noticing';
import { tokensFor } from './playerView';
import type { BoardReader, CampaignRoles, TokenWriter } from './ports';
import { WRITE_ERRORS } from './tokenControl';

export type NoticeDcError =
  'invalid_request' | 'board_not_found' | 'token_not_found' | 'stale_version' | 'unavailable';

export type NoticeDcReply =
  { ok: true; version: number; tokens: BoardToken[] } | { ok: false; error: NoticeDcError };

export type NoticeDcHandlerDeps = NoticeDeps & {
  store: BoardReader & TokenWriter;
  roles: CampaignRoles;
};

/** `'stealth'` takes the difficulty from the creature; it is never guessed. */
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
