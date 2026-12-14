// Generated from src/server/board/placeHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, MAX_BOARD_TOKENS } from '../../domain/board/BoardToken.ts';
import { refusalToPlace } from '../../domain/board/footprint.ts';
import { FOOTPRINT_OF } from '../../domain/board/GridMap.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { parsePlaceBody } from './boardBody.ts';
import { loadBoardForGm } from './gmBoard.ts';
import type { BoardStore, CampaignRoles, PlaceFailure } from './ports.ts';
import { observe } from './sight.ts';

export type PlaceError =
  | 'invalid_request'
  | 'board_not_found'
  | 'owner_not_player'
  | 'out_of_bounds'
  | 'cell_occupied'
  | 'board_full'
  | 'stale_version'
  | 'unavailable';

export type PlaceReply =
  | { ok: true; version: number; tokenId: string; tokens: BoardToken[] }
  | { ok: false; error: PlaceError };

export type PlaceHandlerDeps = {
  store: BoardStore;
  roles: CampaignRoles;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
  /** The id of a token that is new. */
  newId(): string;
};

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'board_not_found',
  limit: 'board_full',
  unavailable: 'unavailable',
} as const satisfies Record<PlaceFailure, PlaceError>;

const REFUSALS = { out_of_bounds: 'out_of_bounds', occupied: 'cell_occupied' } as const;

/**
 * Puts a new token on a board for the game master of its campaign. The server decides what the
 * client has no say in: the id, the size (from the category) and whether the party sees it. The token must
 * lie wholly on the map and on no other token; the ground under it is the game master's to choose. Its
 * owner, if any, must be a player of the campaign. The party's sight is worked out again with the
 * token there, and saved with it.
 */
export function createPlaceHandler({ store, roles, visionFor, newId }: PlaceHandlerDeps) {
  return async (userId: string, body: unknown): Promise<PlaceReply> => {
    const request = parsePlaceBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const loaded = await loadBoardForGm(store, roles, userId, request.boardId, request.version);
    if (!loaded.ok) return loaded;
    const { board } = loaded;
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };

    const { token: wanted } = request;
    if (
      wanted.ownerId !== null &&
      (await roles.roleOf(board.campaignId, wanted.ownerId)) !== 'player'
    ) {
      return { ok: false, error: 'owner_not_player' };
    }
    if (board.tokens.length >= MAX_BOARD_TOKENS) return { ok: false, error: 'board_full' };
    const size = FOOTPRINT_OF[wanted.category];
    const refusal = refusalToPlace(board.map, board.tokens, size, wanted);
    if (refusal) return { ok: false, error: REFUSALS[refusal] };

    const token: BoardToken = {
      ...wanted,
      id: newId(),
      size,
      characterId: null,
      light: null,
      visibleToParty: false,
    };
    const { tokens, sight } = observe(board.map, [...board.tokens, token], vision);
    const saved = await store.placeToken(board.id, token, board.version, sight);
    return saved.ok
      ? { ok: true, version: saved.version, tokenId: token.id, tokens }
      : { ok: false, error: WRITE_ERRORS[saved.error] };
  };
}
