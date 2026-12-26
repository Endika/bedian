// Generated from src/server/board/viewHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { FogMemory } from '../../domain/board/fog/FogMemory.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import { boardFor, canBeSeenAs } from './boardAccess.ts';
import { parseViewBody } from './boardBody.ts';
import { lightsOfExplored, projectMapForPlayers, tokensFor, viewersOf } from './playerView.ts';
import type { BoardReader, CampaignRoles, FogStore, SeatHolders } from './ports.ts';

export type ViewError = 'invalid_request' | 'board_not_found' | 'player_not_found' | 'unavailable';

/** `map` and `fog` are encoded as the web app reads them; `viewer` is `'party'` or a player id. */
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
  store: BoardReader & FogStore;
  roles: CampaignRoles;
  seats: SeatHolders;
  visionFor: ByProfile<VisionPolicy>;
  encode: { map(map: GridMap): unknown; fog(fog: FogMemory): string };
};

/** A player only as the party, of the active board; `'gm'` sees everything. */
export function createViewHandler({ store, roles, seats, visionFor, encode }: ViewHandlerDeps) {
  return async (userId: string, body: unknown): Promise<ViewReply> => {
    const request = parseViewBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const entered = await boardFor({ store, roles }, userId, request.boardId);
    if (!entered || (entered.role === 'player' && request.viewer !== 'party')) {
      return { ok: false, error: 'board_not_found' };
    }
    const { board, role } = entered;
    const whole = request.viewer === 'gm';
    if (!(await canBeSeenAs({ roles, seats }, board.campaignId, request.viewer))) {
      return { ok: false, error: 'player_not_found' };
    }
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };
    // 'party' and 'gm' are nobody's id, so those views carry no token.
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
