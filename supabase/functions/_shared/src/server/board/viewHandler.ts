// Generated from src/server/board/viewHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { FogMemory } from '../../domain/board/fog/FogMemory.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { parseViewBody } from './boardBody.ts';
import { lightsOfExplored, projectMapForPlayers, tokensFor, viewersOf } from './playerView.ts';
import type { BoardStore, CampaignRoles, SeatHolders } from './ports.ts';

export type ViewError = 'invalid_request' | 'board_not_found' | 'player_not_found' | 'unavailable';

/**
 * What a player is sent of a board. `map` and `fog` are written by `encode`, as the web app reads them
 * back; `viewer` is `'party'` or the id of the player the view was asked for.
 */
export type ViewReply =
  | {
      ok: true;
      version: number;
      viewer: string;
      map: unknown;
      backgroundAssetId: string | null;
      fog: string;
      tokens: BoardToken[];
      viewers: string[];
    }
  | { ok: false; error: ViewError };

export type ViewHandlerDeps = {
  store: BoardStore;
  roles: CampaignRoles;
  seats: SeatHolders;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
  encode: { map(map: GridMap): unknown; fog(fog: FogMemory): string };
};

/**
 * Answers with what the server sends a player of a campaign: the map as players hold it
 * (`projectMapForPlayers`) with the lights of what the party has explored, the fog the party remembers and the tokens a player is shown
 * (`tokensFor`), the same functions the move and the door answer with. The game master may ask as the
 * party or as any player of the campaign, or anyone holding a person seat of it, the game master included; a player may ask only as the party, which is what they see,
 * and only of the active board of the campaign: the others are the game master's to prepare.
 * The game master may also ask as `'gm'`: the whole map, secrets included, and every token, over the
 * fog of the party. Anyone else, or a board that is not there, gets `board_not_found`. It writes nothing.
 */
export function createViewHandler({ store, roles, seats, visionFor, encode }: ViewHandlerDeps) {
  return async (userId: string, body: unknown): Promise<ViewReply> => {
    const request = parseViewBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const board = await store.load(request.boardId);
    const role = board ? await roles.roleOf(board.campaignId, userId) : null;
    if (
      !board ||
      role === null ||
      (role === 'player' && (request.viewer !== 'party' || !board.active))
    ) {
      return { ok: false, error: 'board_not_found' };
    }
    const whole = request.viewer === 'gm';
    if (
      !whole &&
      request.viewer !== 'party' &&
      (await roles.roleOf(board.campaignId, request.viewer)) !== 'player' &&
      !(await seats.holdsSeat(board.campaignId, request.viewer))
    ) {
      return { ok: false, error: 'player_not_found' };
    }
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };
    // Neither 'party' nor 'gm' is anyone's id, so a view as one of them carries no token.
    const viewerPerson = role === 'player' ? userId : request.viewer;
    const fog = await store.loadFog(board.id, board.map.width, board.map.height);
    return {
      ok: true,
      version: board.version,
      viewer: request.viewer,
      map: encode.map(
        whole
          ? board.map
          : {
              ...projectMapForPlayers(board.map),
              lights: lightsOfExplored(board.map, fog, vision),
            },
      ),
      backgroundAssetId: board.map.background?.assetId ?? null,
      fog: encode.fog(fog),
      // Stryker disable next-line StringLiteral: equivalent, every role but the game master gets the players' cut
      tokens: tokensFor(whole ? 'gm' : 'player', board.tokens, viewerPerson),
      viewers: viewersOf(board.tokens),
    };
  };
}
