// Generated from src/server/board/placeHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { loadBoardForGm } from './boardAccess.ts';
import { parsePlaceBody } from './boardBody.ts';
import { makeNewTokens } from './newTokens.ts';
import type {
  Bestiary,
  BoardReader,
  CampaignRoles,
  CastRoster,
  PlaceFailure,
  TokenPlacement,
} from './ports.ts';
import { observe } from './sight.ts';

export type PlaceError =
  | 'invalid_request'
  | 'board_not_found'
  | 'owner_not_player'
  | 'out_of_bounds'
  | 'cell_occupied'
  | 'board_full'
  | 'character_not_cast'
  | 'character_on_board'
  | 'stale_version'
  | 'unavailable';

export type PlaceReply =
  | { ok: true; version: number; tokenId: string; tokens: BoardToken[] }
  | { ok: false; error: PlaceError };

export type PlaceHandlerDeps = {
  store: BoardReader & TokenPlacement;
  roles: CampaignRoles;
  roster: CastRoster;
  bestiary: Bestiary;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
  /** The slugs of the ambient scripts a token may carry. */
  ambientScripts: ReadonlySet<string>;
  /** The id of a token that is new. */
  newId(): string;
};

export const PLACE_WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'board_not_found',
  limit: 'board_full',
  unavailable: 'unavailable',
} as const satisfies Record<PlaceFailure, PlaceError>;

/**
 * Puts a new token on a board for the game master of its campaign. The server decides what the
 * client has no say in: the id, the size (from the category) and whether the party sees it. The token must
 * lie wholly on the map and on no other token; the ground under it is the game master's to choose. Its
 * owner, if any, must be a player of the campaign. A token made from a character (`readyTokens`) is
 * all the sheet and the seat say. The party's sight is worked out again with the
 * token there, and saved with it.
 */
export function createPlaceHandler({
  store,
  roles,
  roster,
  bestiary,
  visionFor,
  ambientScripts,
  newId,
}: PlaceHandlerDeps) {
  return async (userId: string, body: unknown): Promise<PlaceReply> => {
    const request = parsePlaceBody(body, ambientScripts);
    if (!request) return { ok: false, error: 'invalid_request' };
    const loaded = await loadBoardForGm(store, roles, userId, request.boardId, request.version);
    if (!loaded.ok) return loaded;
    const { board } = loaded;
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };

    const made = await makeNewTokens(
      board,
      { roles, roster, bestiary },
      [request.token],
      newId,
      // Stryker disable next-line ArrayDeclaration: no token id equals a made-up one, so ignoring it ignores nothing
      [],
    );
    if (!made.ok) return made;
    const { tokens, sight } = observe(board.map, [...board.tokens, ...made.tokens], vision);
    const saved = await store.placeTokens(board.id, made.tokens, board.version, sight);
    return saved.ok
      ? { ok: true, version: saved.version, tokenId: (made.tokens[0] as BoardToken).id, tokens }
      : { ok: false, error: PLACE_WRITE_ERRORS[saved.error] };
  };
}
