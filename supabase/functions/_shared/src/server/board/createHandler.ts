// Generated from src/server/board/createHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { parseCreateBody } from './boardBody.ts';
import { projectMapForPlayers } from './playerView.ts';
import type { BoardCreator, CampaignRoles, CreateFailure, MapLibrary } from './ports.ts';

export type CreateError =
  | 'invalid_request'
  | 'campaign_not_found'
  | 'map_not_found'
  | 'too_many_boards'
  | 'unavailable';

export type CreateReply =
  | { ok: true; boardId: string; version: number }
  | { ok: false; error: CreateError };

export type CreateHandlerDeps = {
  boards: BoardCreator;
  roles: CampaignRoles;
  library: MapLibrary;
};

const FAILURES = {
  limit: 'too_many_boards',
  not_found: 'campaign_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<CreateFailure, CreateError>;

/**
 * Makes a board of a campaign from a map of the game master's own library. The board is a copy: the whole map
 * (secret doors and zones included) goes to the secrets, and players are shown what `projectMapForPlayers`
 * leaves of it, as in every other answer. It starts with no tokens, so the lights that a token carries go
 * with them. Anyone who is not the game master of the campaign is told it is not there.
 */
export function createCreateHandler({ boards, roles, library }: CreateHandlerDeps) {
  return async (userId: string, body: unknown): Promise<CreateReply> => {
    const request = parseCreateBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if ((await roles.roleOf(request.campaignId, userId)) !== 'gm') {
      return { ok: false, error: 'campaign_not_found' };
    }
    const stored = await library.load(userId, request.mapId);
    if (!stored) return { ok: false, error: 'map_not_found' };
    const whole = {
      ...stored,
      tokens: [],
      lights: stored.lights.filter((light) => light.tokenId === null),
    };
    const created = await boards.create({
      campaignId: request.campaignId,
      name: request.name,
      whole,
      shown: projectMapForPlayers(whole),
    });
    return created.ok
      ? { ok: true, boardId: created.boardId, version: created.version }
      : { ok: false, error: FAILURES[created.error] };
  };
}
