// Generated from src/server/board/createHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  type BoardToken,
  DEFAULT_SPEED_FEET,
  MAX_BOARD_TOKENS,
} from '../../domain/board/BoardToken.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { parseCreateBody } from './boardBody.ts';
import { projectMapForPlayers } from './playerView.ts';
import type {
  BoardCreator,
  CampaignProfiles,
  CampaignRoles,
  CreateFailure,
  MapLibrary,
} from './ports.ts';
import { observe } from './sight.ts';

export type CreateError =
  | 'invalid_request'
  | 'campaign_not_found'
  | 'map_not_found'
  | 'too_many_boards'
  | 'map_too_crowded'
  | 'unavailable';

export type CreateReply =
  | { ok: true; boardId: string; version: number }
  | { ok: false; error: CreateError };

export type CreateHandlerDeps = {
  boards: BoardCreator;
  roles: CampaignRoles;
  library: MapLibrary;
  profiles: CampaignProfiles;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
  /** The id of a token that is new: the ones of the library map are not kept, as it may make many boards. */
  newId(): string;
};

const FAILURES = {
  limit: 'too_many_boards',
  not_found: 'campaign_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<CreateFailure, CreateError>;

/**
 * Makes a board of a campaign from a map of the game master's own library. The board is a copy: the whole map
 * (secret doors and zones included) goes to the secrets, and players are shown what `projectMapForPlayers`
 * leaves of it, as in every other answer. The tokens of the map become the tokens of the board, each with a
 * new id, its side, its size, its label and whether it is hidden (a token of the party is never hidden, as players always see it), none of them owned by anyone (the
 * game master gives the party their owners at the table) and at the default speed. The light that a
 * token carries goes with it, kept in the secrets under the new id, and the party sees from the start what
 * its tokens see. Anyone who is not the game master of the campaign is told it is not there.
 */
export function createCreateHandler({
  boards,
  roles,
  library,
  profiles,
  visionFor,
  newId,
}: CreateHandlerDeps) {
  return async (userId: string, body: unknown): Promise<CreateReply> => {
    const request = parseCreateBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if ((await roles.roleOf(request.campaignId, userId)) !== 'gm') {
      return { ok: false, error: 'campaign_not_found' };
    }
    const stored = await library.load(userId, request.mapId);
    if (!stored) return { ok: false, error: 'map_not_found' };
    if (stored.tokens.length > MAX_BOARD_TOKENS) return { ok: false, error: 'map_too_crowded' };
    const profileId = await profiles.profileOf(request.campaignId);
    const vision = profileId === null ? null : visionFor(profileId);
    if (!vision) return { ok: false, error: 'unavailable' };

    const ids = new Map(stored.tokens.map((token) => [token.id, newId()]));
    const whole = {
      ...stored,
      tokens: [],
      lights: stored.lights.map((light) =>
        light.tokenId === null ? light : { ...light, tokenId: ids.get(light.tokenId) as string },
      ),
    };
    const placed: BoardToken[] = stored.tokens.map((token) => ({
      id: ids.get(token.id) as string,
      side: token.side,
      ownerId: null,
      characterId: null,
      x: token.x,
      y: token.y,
      size: token.size,
      category: token.category,
      label: token.label,
      ambientScript: null,
      speedFeet: DEFAULT_SPEED_FEET,
      darkvisionFeet: 0,
      light: null,
      copyOf: null,
      cover: null,
      visibleToParty: false,
      hidden: token.side === 'party' ? false : token.hidden,
    }));
    const { tokens, sight } = observe(whole, placed, vision);
    const created = await boards.create({
      campaignId: request.campaignId,
      name: request.name,
      whole,
      shown: projectMapForPlayers(whole),
      tokens,
      explored: sight.explored,
    });
    return created.ok
      ? { ok: true, boardId: created.boardId, version: created.version }
      : { ok: false, error: FAILURES[created.error] };
  };
}
