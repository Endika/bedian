// Generated from src/server/board/gatherHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { inRows } from '../../domain/board/formation.ts';
import type { PasteSpot } from '../../domain/board/pastePlan.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { CampaignTables } from '../ai/dossierPorts.ts';
import { planArrivalOn } from './arrivalOn.ts';
import { boardFor } from './boardAccess.ts';
import { parseGatherBody } from './boardBody.ts';
import { readyTokens } from './castTokens.ts';
import { makeNewTokens } from './newTokens.ts';
import { PLACE_WRITE_ERRORS, type PlaceError } from './placeHandler.ts';
import type {
  Bestiary,
  BoardReader,
  CampaignRoles,
  CastPlacement,
  CastRoster,
  TokenPlacement,
} from './ports.ts';
import { observe } from './sight.ts';
import { isRealParty } from './transferHandler.ts';

export type GatherError = PlaceError | 'nobody_to_gather' | 'no_room';

export type GatherReply =
  { ok: true; version: number; placed: number } | { ok: false; error: GatherError };

export type GatherHandlerDeps = {
  store: BoardReader & TokenPlacement;
  roles: CampaignRoles;
  roster: CastRoster;
  placement: CastPlacement;
  tables: CampaignTables;
  bestiary: Bestiary;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
  /** The id of a token that is new. */
  newId(): string;
};

/**
 * Brings to a board, for the game master of its campaign, the characters cast in the seats of the
 * campaign that stand on none of its boards, so that a table that has just begun finds its party on the
 * first map. Where the AI is the game master a player may bring their own, which nobody else would. They arrive as a
 * transfer's party does (`planArrivalOn`), beside the party if it is there or else at the entrance of the map, on
 * ground to stand on and clear of every token there, and are made as a place-many makes them
 * (`makeNewTokens`): all of them or none, with one move of the version, which must be the one sent.
 */
export function createGatherHandler({
  store,
  roles,
  roster,
  placement,
  tables,
  bestiary,
  visionFor,
  newId,
}: GatherHandlerDeps) {
  return async (userId: string, body: unknown): Promise<GatherReply> => {
    const request = parseGatherBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const found = await boardFor({ store, roles }, userId, request.boardId);
    if (!found) return { ok: false, error: 'board_not_found' };
    const { board, role } = found;
    const mayGather = async () =>
      role === 'gm' || (await tables.load(board.campaignId))?.tableSettings.gmMode === 'ia';
    if (!(await mayGather())) return { ok: false, error: 'board_not_found' };
    if (board.version !== request.version) return { ok: false, error: 'stale_version' };
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };

    const unplaced = await placement.unplacedIn(board.campaignId);
    const asked = unplaced.map((characterId) => ({ characterId, x: 0, y: 0 }));
    const cast = await readyTokens(board, roster, asked);
    if (!cast.ok) return cast;
    const ready = {
      tokens: cast.tokens.filter(({ ownerId }) => role === 'gm' || ownerId === userId),
    };
    if (ready.tokens.length === 0) return { ok: false, error: 'nobody_to_gather' };

    const plan = planArrivalOn(
      board.map,
      inRows(ready.tokens),
      board.tokens,
      board.tokens.find(isRealParty),
    );
    if (!plan.ok) return { ok: false, error: 'no_room' };
    const wanted = ready.tokens.map(({ characterId }, index) => ({
      characterId: characterId as string,
      ...(plan.spots[index] as PasteSpot).at,
    }));

    const made = await makeNewTokens(board, { roles, roster, bestiary }, wanted, newId);
    if (!made.ok) return made;
    const { sight } = observe(board.map, [...board.tokens, ...made.tokens], vision);
    const saved = await store.placeTokens(board.id, made.tokens, board.version, sight);
    return saved.ok
      ? { ok: true, version: saved.version, placed: made.tokens.length }
      : { ok: false, error: PLACE_WRITE_ERRORS[saved.error] };
  };
}
