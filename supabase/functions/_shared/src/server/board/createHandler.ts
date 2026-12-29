// Generated from src/server/board/createHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { placeTown } from '../../domain/ambient/placeTown.ts';
import {
  type BoardToken,
  DEFAULT_SPEED_FEET,
  isMonsterId,
  MAX_BOARD_TOKENS,
} from '../../domain/board/BoardToken.ts';
import {
  BOARD_NAME_MAX_LENGTH,
  cleanBoardName,
  DEFAULT_BOARD_NAME,
} from '../../domain/board/boardName.ts';
import { NO_BARS } from '../../domain/board/tokenBars.ts';
import { NO_CONDITIONS, NO_DEATH_SAVES } from '../../domain/board/tokenConditions.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import { parseCreateBody } from './boardBody.ts';
import { projectMapForPlayers } from './playerView.ts';
import type {
  Bestiary,
  BoardCreator,
  CampaignProfiles,
  CampaignRoles,
  CreateFailure,
  MapLibrary,
  Townsfolk,
} from './ports.ts';
import { observe } from './sight.ts';
import { withStartingHp } from './startingHp.ts';

export type CreateError =
  | 'invalid_request'
  | 'campaign_not_found'
  | 'map_not_found'
  | 'too_many_boards'
  | 'map_too_crowded'
  | 'unavailable';

export type CreateReply =
  | { ok: true; boardId: string; version: number; reused?: boolean }
  | { ok: false; error: CreateError };

export type CreateHandlerDeps = {
  boards: BoardCreator;
  roles: CampaignRoles;
  library: MapLibrary;
  townsfolk: Pick<Townsfolk, 'ofMap'>;
  profiles: CampaignProfiles;
  bestiary: Bestiary;
  visionFor: ByProfile<VisionPolicy>;
  /** The library map's token ids are not reused, as a map may make many boards. */
  newId(): string;
};

const FAILURES = {
  limit: 'too_many_boards',
  not_found: 'campaign_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<CreateFailure, CreateError>;

export type BoardRequest = {
  campaignId: string;
  mapId: string;
  /** Null names it after the map. */
  name: string | null;
};

const BLANK_TOKEN = {
  ownerId: null,
  characterId: null,
  ambientScript: null,
  monsterId: null,
  speedFeet: DEFAULT_SPEED_FEET,
  darkvisionFeet: 0,
  light: null,
  copyOf: null,
  cover: null,
  visibleToParty: false,
  hpCurrent: null,
  hpMax: null,
  hpState: null,
  bars: NO_BARS,
  borderColor: null,
  noticeDc: null,
  portraitAssetId: null,
  defaultPortrait: null,
  conditions: NO_CONDITIONS,
  exhaustion: 0,
  deathSaves: NO_DEATH_SAVES,
} as const;

const nameOfMap = (name: string): string =>
  cleanBoardName([...name].slice(0, BOARD_NAME_MAX_LENGTH).join('')) ?? DEFAULT_BOARD_NAME;

/** The whole map goes to the secrets; players see only its projection. */
export function createCreateHandler(deps: CreateHandlerDeps) {
  const make = createBoardMaker(deps);
  return async (userId: string, body: unknown): Promise<CreateReply> => {
    const request = parseCreateBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if ((await deps.roles.roleOf(request.campaignId, userId)) !== 'gm') {
      return { ok: false, error: 'campaign_not_found' };
    }
    return make(userId, request);
  };
}

/** The caller has already checked that the person is the game master. */
export function createBoardMaker({
  boards,
  library,
  townsfolk,
  profiles,
  bestiary,
  visionFor,
  newId,
}: CreateHandlerDeps) {
  return async (userId: string, request: BoardRequest): Promise<CreateReply> => {
    const loaded = await library.load(userId, request.mapId);
    if (!loaded) return { ok: false, error: 'map_not_found' };
    const { map: stored } = loaded;
    if (stored.tokens.length > MAX_BOARD_TOKENS) return { ok: false, error: 'map_too_crowded' };
    const profileId = await profiles.profileOf(request.campaignId);
    if (profileId === null) return { ok: false, error: 'unavailable' };
    const vision = visionFor(profileId);
    if (!vision) return { ok: false, error: 'unavailable' };

    const ids = new Map(stored.tokens.map((token) => [token.id, newId()]));
    const whole = {
      ...stored,
      tokens: [],
      lights: stored.lights.map((light) =>
        light.tokenId === null ? light : { ...light, tokenId: ids.get(light.tokenId) as string },
      ),
    };
    const drawn: BoardToken[] = stored.tokens.map((token) => ({
      ...BLANK_TOKEN,
      id: ids.get(token.id) as string,
      side: token.side,
      x: token.x,
      y: token.y,
      size: token.size,
      category: token.category,
      label: token.label,
      monsterId: isMonsterId(token.monsterId) ? token.monsterId : null,
      hidden: token.side === 'party' ? false : token.hidden,
    }));
    const pieces = await withStartingHp(drawn, profileId, bestiary);
    const towns = await townsfolk.ofMap(request.campaignId, request.mapId);
    const people = placeTown(stored, {
      people: towns.flatMap((town) => town.people),
      talks: towns.flatMap((town) => town.talks),
    }).map(
      ({ person, at }): BoardToken => ({
        ...BLANK_TOKEN,
        id: newId(),
        side: 'ambient',
        ...at,
        size: 1,
        category: 'medium',
        label: person.name,
        ambientScript: person.id,
        hidden: false,
      }),
    );
    const placed = [...pieces, ...people].slice(0, MAX_BOARD_TOKENS);
    const { tokens, sight } = observe(whole, placed, vision);
    const created = await boards.create({
      campaignId: request.campaignId,
      name: request.name ?? nameOfMap(loaded.name),
      sourceMapId: request.mapId,
      whole,
      shown: projectMapForPlayers(whole),
      tokens,
      explored: sight.explored,
    });
    return created.ok ? created : { ok: false, error: FAILURES[created.error] };
  };
}
