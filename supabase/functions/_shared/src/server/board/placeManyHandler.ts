// Generated from src/server/board/placeManyHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import { loadBoardForGm } from './boardAccess.ts';
import { parsePlaceManyBody } from './boardBody.ts';
import { makeNewTokens } from './newTokens.ts';
import { PLACE_WRITE_ERRORS, type PlaceError } from './placeHandler.ts';
import type { Bestiary, BoardReader, CampaignRoles, CastRoster, TokenPlacement } from './ports.ts';
import { observe } from './sight.ts';

export type PlaceManyError = PlaceError;

export type PlaceManyReply =
  | { ok: true; version: number; tokenIds: string[]; tokens: BoardToken[] }
  | { ok: false; error: PlaceManyError };

export type PlaceManyHandlerDeps = {
  store: BoardReader & TokenPlacement;
  roles: CampaignRoles;
  roster: CastRoster;
  bestiary: Bestiary;
  visionFor: ByProfile<VisionPolicy>;
  ambientScripts: ReadonlySet<string>;
  newId(): string;
};

/** All or nothing, with no overlap, one sight update and one version move. */
export function createPlaceManyHandler({
  store,
  roles,
  roster,
  bestiary,
  visionFor,
  ambientScripts,
  newId,
}: PlaceManyHandlerDeps) {
  return async (userId: string, body: unknown): Promise<PlaceManyReply> => {
    const request = parsePlaceManyBody(body, ambientScripts);
    if (!request) return { ok: false, error: 'invalid_request' };
    const loaded = await loadBoardForGm(store, roles, userId, request.boardId, request.version);
    if (!loaded.ok) return loaded;
    const { board } = loaded;
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };

    const made = await makeNewTokens(
      board,
      { roles, roster, bestiary },
      request.tokens,
      newId,
      request.ignoring,
    );
    if (!made.ok) return made;
    const { tokens, sight } = observe(board.map, [...board.tokens, ...made.tokens], vision);
    const saved = await store.placeTokens(board.id, made.tokens, board.version, sight);
    return saved.ok
      ? { ok: true, version: saved.version, tokenIds: made.tokens.map(({ id }) => id), tokens }
      : { ok: false, error: PLACE_WRITE_ERRORS[saved.error] };
  };
}
