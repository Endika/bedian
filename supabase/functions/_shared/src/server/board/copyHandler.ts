// Generated from src/server/board/copyHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { MAX_BOARD_TOKENS } from '../../domain/board/BoardToken.ts';
import { freeCellsAround } from '../../domain/board/copyCells.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { loadBoardForGm } from './boardAccess.ts';
import { parseCopyBody } from './boardBody.ts';
import type { BoardReader, CampaignRoles, PlaceFailure, TokenPlacement } from './ports.ts';
import { observe } from './sight.ts';

export type CopyError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'board_full'
  | 'no_room_for_copies'
  | 'stale_version'
  | 'unavailable';

export type CopyReply =
  | { ok: true; version: number; tokenIds: string[]; tokens: BoardToken[] }
  | { ok: false; error: CopyError };

export type CopyHandlerDeps = {
  store: BoardReader & TokenPlacement;
  roles: CampaignRoles;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
  /** The id of a token that is new. */
  newId(): string;
};

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'token_not_found',
  limit: 'board_full',
  unavailable: 'unavailable',
} as const satisfies Record<PlaceFailure, CopyError>;

/**
 * Makes illusory copies of a token for the game master of its campaign: Mirror Image, a Simulacrum, a
 * double. Each copy is the token again in everything a player can read (name, side, size, owner,
 * character, speed, senses, whether it is hidden) and stands on the free cell nearest to it. The
 * server alone keeps which is the original, apart from the tokens: the answer is for the game
 * master, and a player is never told. A copy cannot be made of a copy, of a disguised token or of scenery, and the board
 * must have the room for all of them, in tokens and in cells. The copies do not look: the sight of the
 * party is worked out as before, from the original alone.
 */
export function createCopyHandler({ store, roles, visionFor, newId }: CopyHandlerDeps) {
  return async (userId: string, body: unknown): Promise<CopyReply> => {
    const request = parseCopyBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const loaded = await loadBoardForGm(store, roles, userId, request.boardId, request.version);
    if (!loaded.ok) return loaded;
    const { board } = loaded;
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };
    const original = board.tokens.find((token) => token.id === request.tokenId);
    if (!original) return { ok: false, error: 'token_not_found' };
    if (original.copyOf !== null || original.cover !== null || original.side === 'ambient') {
      return { ok: false, error: 'invalid_request' };
    }
    if (board.tokens.length + request.count > MAX_BOARD_TOKENS) {
      return { ok: false, error: 'board_full' };
    }
    const cells = freeCellsAround(board.map, board.tokens, original.size, original, request.count);
    if (!cells) return { ok: false, error: 'no_room_for_copies' };

    const copies = cells.map(
      (cell): BoardToken => ({
        ...original,
        id: newId(),
        x: cell.x,
        y: cell.y,
        copyOf: original.id,
      }),
    );
    const { tokens, sight } = observe(board.map, [...board.tokens, ...copies], vision);
    const saved = await store.placeTokens(board.id, copies, board.version, sight);
    return saved.ok
      ? { ok: true, version: saved.version, tokenIds: copies.map(({ id }) => id), tokens }
      : { ok: false, error: WRITE_ERRORS[saved.error] };
  };
}
