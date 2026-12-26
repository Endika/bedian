// Generated from src/server/board/disguiseHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import { loadBoardForGm } from './boardAccess.ts';
import { parseDisguiseBody } from './boardBody.ts';
import type { BoardReader, CampaignRoles, TokenWriter } from './ports.ts';
import { observe } from './sight.ts';
import { WRITE_ERRORS } from './tokenControl.ts';

export type DisguiseError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'token_linked'
  | 'stale_version'
  | 'unavailable';

export type DisguiseReply =
  { ok: true; version: number; tokens: BoardToken[] } | { ok: false; error: DisguiseError };

export type DisguiseHandlerDeps = {
  store: BoardReader & TokenWriter;
  roles: CampaignRoles;
  visionFor: ByProfile<VisionPolicy>;
  portraits: ReadonlySet<string>;
};

/** Players read only the cover; the truth stays with the server and the GM. */
export function createDisguiseHandler({ store, roles, visionFor, portraits }: DisguiseHandlerDeps) {
  return async (userId: string, body: unknown): Promise<DisguiseReply> => {
    const request = parseDisguiseBody(body, portraits);
    if (!request) return { ok: false, error: 'invalid_request' };
    const loaded = await loadBoardForGm(store, roles, userId, request.boardId, request.version);
    if (!loaded.ok) return loaded;
    const { board } = loaded;
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };
    const current = board.tokens.find((token) => token.id === request.tokenId);
    if (!current) return { ok: false, error: 'token_not_found' };
    const { cover } = request;
    const isTheTruth =
      cover.label === current.label && cover.side === current.side && cover.portrait === null;
    if (
      (current.side !== 'foe' && current.side !== 'neutral') ||
      current.characterId !== null ||
      isTheTruth
    ) {
      return { ok: false, error: 'invalid_request' };
    }
    if (current.copyOf !== null || board.tokens.some((token) => token.copyOf === current.id)) {
      return { ok: false, error: 'token_linked' };
    }
    if (
      current.cover?.label === cover.label &&
      current.cover.side === cover.side &&
      current.cover.portrait === cover.portrait
    ) {
      return { ok: true, version: board.version, tokens: board.tokens };
    }

    const covered: BoardToken = { ...current, cover };
    const { tokens, sight } = observe(
      board.map,
      board.tokens.map((token) => (token.id === covered.id ? covered : token)),
      vision,
    );
    const saved = await store.coverToken(board.id, covered, board.version, sight);
    return saved.ok
      ? { ok: true, version: saved.version, tokens }
      : { ok: false, error: WRITE_ERRORS[saved.error] };
  };
}
