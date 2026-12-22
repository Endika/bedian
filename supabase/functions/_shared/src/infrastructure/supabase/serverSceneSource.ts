// Generated from src/infrastructure/supabase/serverSceneSource.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { buildContext, type ContextBudget } from '../../application/ai/buildContext.ts';
import { buildCompanionContext } from '../../application/ai/companionInstructions.ts';
import { placedAmbientOf, renderAmbient } from '../../application/ai/renderAmbient.ts';
import {
  type FoundView,
  type PartyMember,
  type SceneView,
  speaksOf,
  type Turn,
} from '../../application/ai/renderContext.ts';
import { describeGround } from '../../application/ai/renderGround.ts';
import { decodeFog } from '../../application/board/fogCodec.ts';
import { migrateMapData } from '../../application/board/mapCodec.ts';
import { fromRecord } from '../../application/character/characterDto.ts';
import { rollMessageFromRow } from '../../application/dice/RollMessage.ts';
import type { AmbientScript } from '../../domain/ambient/AmbientScript.ts';
import {
  type BoardToken,
  isShownToPlayers,
  looksForParty,
  mayBeVoiced,
  shownFace,
  shownToPlayers,
} from '../../domain/board/BoardToken.ts';
import { isExplored } from '../../domain/board/fog/FogMemory.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import type { GroundMap } from '../../domain/board/groundRows.ts';
import { isPropKnown, propsOf } from '../../domain/board/props.ts';
import type { Dossier } from '../../domain/campaign/dossier/Dossier.ts';
import { parseDossier } from '../../domain/campaign/dossier/parseDossier.ts';
import type { Character } from '../../domain/character/Character.ts';
import { characterAtTable } from '../../domain/mechanics/homebrewAtTable.ts';
import { standardMechanics } from '../../domain/mechanics/MechanicsRegistry.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type { CompanionSceneSource } from '../../server/ai/companionPorts.ts';
import type { SceneSource } from '../../server/ai/gmPorts.ts';
import type { FoundReader } from '../../server/board/aiFound.ts';
import type { CombatReader } from '../../server/combat/sceneReader.ts';
import type { RestStore } from '../../server/rest/ports.ts';
import { AI_CAST_COLUMNS } from './aiCast.ts';
import { homebrewTables, type ServerHomebrewApi } from './serverHomebrewTables.ts';
import { createSessionMemory, type SessionMemoryApi } from './serverSessionMemory.ts';
import { type TableSettingsColumns, tableSettingsFromRow } from './tableSettingsRow.ts';
import { type StoredTokenRow, TOKEN_COLUMNS, toToken } from './tokenRow.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/** Where the rules of a campaign come from; null for a profile that has none. */
export type RuleProfiles = {
  load(profileId: string): Promise<RuleProfile | null>;
};

/** What the scene reads of the days of a table: the day it is on and who is in the short rest that is open. */
export type RestReader = Pick<RestStore, 'day' | 'window'>;

export type SceneBoardRow = {
  id: string;
  name: string;
  map_snapshot: unknown;
  schema_version: number;
  source_map_id: string | null;
  campaigns:
    | (TableSettingsColumns & {
        profile_id: string;
        /** Only to tell whether the table has sessions: their summaries are read apart, and only then. */
        game_sessions: { number: number }[];
      })
    | null;
};

type SceneCharacterRow = {
  id: string;
  profile_id: string;
  schema_version: number;
  data: unknown;
  updated_at: string;
};

const BOARD_COLUMNS =
  'id, name, map_snapshot, schema_version, source_map_id, campaigns!boards_campaign_id_fkey(profile_id, play_mode, gm_mode, lines, veils, romance, distance_unit, reply_length, bar_colors, game_sessions(number))';
const CHARACTER_COLUMNS = 'id, profile_id, schema_version, data, updated_at';

/**
 * The slice of a service-role Supabase client the scene uses. It reads the snapshot of the map,
 * which players may see, and never `board_secrets`.
 */
export type ServerSceneApi = SessionMemoryApi &
  ServerHomebrewApi & {
    from(table: 'boards'): {
      select(columns: typeof BOARD_COLUMNS): {
        eq(
          column: 'id',
          value: string,
        ): {
          eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<SceneBoardRow> };
        };
      };
    };
    from(table: 'fog'): {
      select(columns: 'explored'): {
        eq(
          column: 'board_id',
          value: string,
        ): {
          eq(column: 'group_key', value: 'party'): { maybeSingle(): Reply<{ explored: string }> };
        };
      };
    };
    from(table: 'campaign_dossiers'): {
      select(columns: 'data'): {
        eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<{ data: unknown }> };
      };
    };
    from(table: 'tokens'): {
      select(columns: typeof TOKEN_COLUMNS): {
        eq(column: 'board_id', value: string): Reply<StoredTokenRow[]>;
      };
    };
    from(table: 'rolls'): {
      select(columns: '*'): {
        eq(
          column: 'campaign_id',
          value: string,
        ): {
          eq(
            column: 'visibility',
            value: 'public',
          ): {
            order(
              column: 'created_at',
              options: { ascending: false },
            ): { limit(count: number): Reply<unknown[]> };
          };
        };
      };
    };
    from(table: 'campaign_members'): {
      select(columns: 'user_id'): {
        eq(column: 'campaign_id', value: string): Reply<{ user_id: string }[]>;
      };
    };
    from(table: 'seat_characters'): {
      select(columns: typeof AI_CAST_COLUMNS): {
        eq(
          column: 'campaign_seats.campaign_id',
          value: string,
        ): {
          eq(column: 'campaign_seats.controller', value: 'ai'): Reply<{ character_id: string }[]>;
        };
      };
    };
    from(table: 'characters'): {
      select(columns: typeof CHARACTER_COLUMNS): {
        in(
          column: 'id',
          values: readonly string[],
        ): {
          in(
            column: 'owner_id',
            values: readonly string[],
          ): { eq(column: 'profile_id', value: string): Reply<SceneCharacterRow[]> };
        };
      };
    };
  };

/** The rolls the game master is shown: the last ten are the last few exchanges of a scene, and old ones do not change what happens next. */
export const RECENT_ROLLS = 10;

/**
 * What the summaries of the sessions before may take, in estimated tokens: the newest is always whole (the longest a
 * summary can be, written with every character escaped, is under this) and the older ones are left out when they do not fit.
 */
const SUMMARIES_TOKENS = 4_500;

/**
 * About 16 000 estimated tokens in all. The rules, the sheets and the scene are always whole and
 * come to a few thousand; one call is priced for about 10 000 tokens read (`DEFAULT_TURN_LIMITS`),
 * and 16 000 tokens of Sonnet input cost under the 50 000 micro-USD that call is estimated at, with
 * room for the long scenes of a table. The turns get a quarter of it and the summaries `SUMMARIES_TOKENS`.
 */
export const SCENE_BUDGET: ContextBudget = {
  turns: 4_000,
  summaries: SUMMARIES_TOKENS,
  total: 16_000,
};

/** Who speaks a turn when the person has no single character on the board. */
export const UNNAMED_AUTHOR = 'Jugador';

const failed = (): never => {
  throw new Error('scene lookup failed');
};

async function rowsOf<T>(reply: Reply<T[]>): Promise<T[]> {
  const { data, error } = await reply;
  return error || data === null ? failed() : data;
}

/** The dossier of the campaign, or null when it has none. One that cannot be read does not stop the turn: the game master is told it is ignored. */
async function dossierOf(
  api: ServerSceneApi,
  campaignId: string,
): Promise<Dossier | 'unreadable' | null> {
  const { data, error } = await api
    .from('campaign_dossiers')
    .select('data')
    .eq('campaign_id', campaignId)
    .maybeSingle();
  if (error) return failed();
  if (!data) return null;
  const parsed = parseDossier(data.data);
  return parsed.ok ? parsed.dossier : 'unreadable';
}

/**
 * Which cells of the map the party has seen or remembers, by index: all of them on a map with no fog, and on one with
 * fog those it has explored. A memory that cannot be read, or none, knows no cell, so nothing of a room that was never
 * seen can reach the model.
 */
async function partyKnows(
  api: ServerSceneApi,
  boardId: string,
  map: Pick<GridMap, 'width' | 'height' | 'fog'>,
): Promise<(index: number) => boolean> {
  if (!map.fog) return () => true;
  const { data, error } = await api
    .from('fog')
    .select('explored')
    .eq('board_id', boardId)
    .eq('group_key', 'party')
    .maybeSingle();
  if (error) return failed();
  const memory = data ? decodeFog(data.explored, map.width, map.height) : null;
  return (index) => memory !== null && isExplored(memory, index);
}

type SceneData = {
  profile: RuleProfile;
  table: NonNullable<ReturnType<typeof tableSettingsFromRow>>;
  dossier: Dossier | 'unreadable' | null;
  scene: SceneView;
  tokens: BoardToken[];
  map: GroundMap;
  /** Whether the party has seen or remembers a cell of the map, by index. */
  known: () => Promise<(index: number) => boolean>;
  seated: { character: Character; token: BoardToken; companion: boolean }[];
  /** Whether the table has any session: with none there are no summaries to ask for. */
  hasSessions: boolean;
};

/** Reads a character as it plays at the table: a homebrew item that does not count there does nothing special. */
async function tableReader(
  api: ServerHomebrewApi,
  campaignId: string,
  profile: RuleProfile,
  characters: readonly Character[],
): Promise<(character: Character) => Character> {
  const makers = characters.filter(({ homebrew }) => homebrew !== undefined);
  if (makers.length === 0) return (character) => character;
  const tableOf = await homebrewTables(
    api,
    campaignId,
    makers.map(({ id }) => id),
  );
  const { homebrew } = standardMechanics.forProfile(profile);
  return (character) => characterAtTable(character, tableOf(character.id), homebrew, profile);
}

/**
 * Everything both readers of a board share: the snapshot of the map, the tokens, the public rolls
 * and the sheets of the party, or null when the board, the campaign or its profile is not there.
 */
async function readScene(
  api: ServerSceneApi,
  profiles: RuleProfiles,
  rests: RestReader,
  campaignId: string,
  boardId: string,
): Promise<SceneData | null> {
  const { data: board, error } = await api
    .from('boards')
    .select(BOARD_COLUMNS)
    .eq('id', boardId)
    .eq('campaign_id', campaignId)
    .maybeSingle();
  if (error) return failed();
  if (!board?.campaigns) return null;
  const profile = await profiles.load(board.campaigns.profile_id);
  if (!profile) return null;
  const table = tableSettingsFromRow(board.campaigns) ?? failed();
  const dossier = await dossierOf(api, campaignId);
  const map = migrateMapData(board.map_snapshot, board.schema_version) ?? failed();

  const props = propsOf(map);
  let memory: Promise<(index: number) => boolean> | null = null;
  const known = () => (memory ??= partyKnows(api, boardId, map));
  const tokens = (
    await rowsOf(api.from('tokens').select(TOKEN_COLUMNS).eq('board_id', boardId))
  ).map(toToken);

  const rollRows = await rowsOf(
    api
      .from('rolls')
      .select('*')
      .eq('campaign_id', campaignId)
      .eq('visibility', 'public')
      .order('created_at', { ascending: false })
      .limit(RECENT_ROLLS),
  );
  const rolls = rollRows.map((row) => rollMessageFromRow(row) ?? failed()).reverse();

  // A copy bears the character of the token it copies, but is nobody of the party.
  const partyTokens = tokens.filter(
    (t) => t.side === 'party' && t.characterId !== null && t.copyOf === null,
  );
  const members = await rowsOf(
    api.from('campaign_members').select('user_id').eq('campaign_id', campaignId),
  );
  const aiCast = await rowsOf(
    api
      .from('seat_characters')
      .select(AI_CAST_COLUMNS)
      .eq('campaign_seats.campaign_id', campaignId)
      .eq('campaign_seats.controller', 'ai'),
  );
  // Only the sheets of the campaign's own members, and of its own profile: a character of anyone
  // else, or of another profile, is left out, and so is the token that points at it.
  const characterRows = await rowsOf(
    api
      .from('characters')
      .select(CHARACTER_COLUMNS)
      .in(
        'id',
        partyTokens.map((t) => t.characterId as string),
      )
      .in(
        'owner_id',
        members.map((m) => m.user_id),
      )
      .eq('profile_id', board.campaigns.profile_id),
  );
  // A sheet that can no longer be read is left out like one of another profile, so one person's
  // old sheet does not stop the table.
  const characters = new Map<string, Character>(
    characterRows.flatMap((row) => {
      const stored = fromRecord({
        id: row.id,
        profileId: row.profile_id,
        schemaVersion: row.schema_version,
        data: row.data,
        updatedAt: row.updated_at,
      });
      return stored ? [[row.id, stored.character] as const] : [];
    }),
  );
  const atTable = await tableReader(api, campaignId, profile, [...characters.values()]);
  const seated = partyTokens.flatMap((token) => {
    const stored = characters.get(token.characterId as string);
    const character = stored && atTable(stored);
    return character
      ? [
          {
            character,
            token,
            companion: aiCast.some((cast) => cast.character_id === character.id),
          },
        ]
      : [];
  });
  const window = await rests.window(campaignId);
  let seenProps = props;
  if (props.length > 0) {
    const knows = await known();
    seenProps = props.filter((prop) => isPropKnown(prop, map.width, knows));
  }
  return {
    profile,
    table,
    dossier,
    tokens,
    map,
    known,
    seated,
    hasSessions: board.campaigns.game_sessions.length > 0,
    scene: {
      location: board.name,
      mapId: board.source_map_id,
      mapWidth: map.width,
      mapHeight: map.height,
      cellFeet: map.cellFeet,
      tokens,
      props: seenProps,
      day: await rests.day(campaignId),
      shortRest: seated
        .filter(({ character }) => window.includes(character.id))
        .map(({ character }) => character.name),
      rolls,
      rollers: new Map(
        rolls.flatMap(({ actorId }) => {
          const character = soleCharacterOf(seated, actorId);
          return character === null ? [] : [[actorId, character.name] as const];
        }),
      ),
    },
  };
}

/** What `looking` found of what the map hides, as the characters that found it are called at the table. */
async function foundBy(
  found: FoundReader,
  boardId: string,
  looking: readonly BoardToken[],
): Promise<FoundView[]> {
  const names = new Map(looking.map((token) => [token.id, shownFace(token).label]));
  const read = await found(boardId, [...names.keys()]);
  return (read ?? []).map(({ zoneId, kind, cells, clue, by }) => ({
    id: zoneId,
    kind,
    cells,
    ...(clue && { clue }),
    by: by.map((tokenId) => names.get(tokenId) as string),
  }));
}

/** What the ground is told around: the party and the creatures the party sees, never one that is hidden. */
const shownAnchors = (tokens: readonly BoardToken[]): BoardToken[] =>
  tokens.filter(isShownToPlayers);

const partyOf = (seated: SceneData['seated']): PartyMember[] =>
  seated.map(({ character, token, companion }) => ({
    character,
    tokenId: token.id,
    companion,
    exhaustion: token.exhaustion,
  }));

/** The one character of the person who is not a companion, or null when they have none or several. */
function soleCharacterOf(seated: SceneData['seated'], userId: string): Character | null {
  const own = seated.filter(({ token, companion }) => !companion && token.ownerId === userId);
  return own.length === 1 ? (own[0] as { character: Character }).character : null;
}

/** Who speaks a turn: the name of the one character of the person, or a neutral label when they have none or several. */
const authorOf = (seated: SceneData['seated'], userId: string): string =>
  soleCharacterOf(seated, userId)?.name ?? UNNAMED_AUTHOR;

const turnsOf = (author: string, input: string | null): Turn[] =>
  input === null ? [] : [{ author, text: input }];

/**
 * The scene of a board as the game master reads it: the snapshot of the map, the tokens, the public
 * rolls and the sheets of the party, which a player is shown too, and the dossier of the campaign,
 * which only the game master is, and the background characters in sight with the script each plays. The
 * location is the name of the board. The summaries of the sessions before are the ones for the game master,
 * read only when the table has sessions.
 */
export function createServerSceneSource(
  api: ServerSceneApi,
  profiles: RuleProfiles,
  ambientScripts: readonly AmbientScript[],
  combat: CombatReader,
  found: FoundReader,
  rests: RestReader,
): SceneSource {
  const memory = createSessionMemory(api);
  return {
    async load({ campaignId, boardId, userId, input, turns: given }) {
      const data = await readScene(api, profiles, rests, campaignId, boardId);
      if (!data) return null;
      const { profile, table, dossier, scene, tokens, seated, map } = data;
      const turns = given ?? turnsOf(authorOf(seated, userId), input);
      return {
        blocks: buildContext(
          {
            profile,
            table,
            dossier,
            party: partyOf(seated),
            summaries: data.hasSessions ? await memory.gm(campaignId) : [],
            scene: {
              ...scene,
              found: await foundBy(found, boardId, tokens.filter(looksForParty)),
              ground: describeGround(map, shownAnchors(tokens), () => true),
            },
            ambient: renderAmbient(ambientScripts, placedAmbientOf(tokens)),
            combat: await combat.read(campaignId, 'gm'),
            turns,
          },
          SCENE_BUDGET,
        ),
        gmMode: table.gmMode,
        // The game master gives voice to what the party sees, never to a player character, a companion or a creature that cannot speak.
        speakerIds: tokens
          .filter((t) => mayBeVoiced(t, speaksOf(t, profile.monsters)))
          .map((t) => t.id),
      };
    },
  };
}

/**
 * The scene of a board as one AI companion reads it: what the party sees, without the dossier, and
 * under the instructions, the sheet and the stored personality of that companion. The character must
 * sit in an `ai` seat of the campaign and have its token on the board, or there is no such companion.
 */
export function createServerCompanionSceneSource(
  api: ServerSceneApi,
  profiles: RuleProfiles,
  combat: CombatReader,
  found: FoundReader,
  rests: RestReader,
): CompanionSceneSource {
  const memory = createSessionMemory(api);
  return {
    async load({ campaignId, boardId, userId, companionId, input, turns }) {
      const data = await readScene(api, profiles, rests, campaignId, boardId);
      if (!data) return null;
      const self = data.seated.find(
        ({ character, companion }) => companion && character.id === companionId,
      );
      if (!self) return null;
      // A companion is a player at the table: it reads the scene as the players do, not the secrets of the game master.
      const { profile, table, seated } = data;
      const knows = await data.known();
      const scene = {
        ...data.scene,
        found: await foundBy(found, boardId, [self.token]),
        ground: describeGround(data.map, shownAnchors(data.tokens), (x, y) =>
          knows(y * data.map.width + x),
        ),
        tokens: data.scene.tokens
          .filter(({ hidden }) => !hidden)
          .map((token) => shownToPlayers(token, null)),
      };
      return {
        tokenId: self.token.id,
        characterId: companionId,
        blocks: buildCompanionContext(
          {
            profile,
            table,
            self: {
              character: self.character,
              tokenId: self.token.id,
              exhaustion: self.token.exhaustion,
            },
            others: partyOf(seated.filter((member) => member !== self)),
            summaries: data.hasSessions ? await memory.group(campaignId) : [],
            scene,
            combat: await combat.read(campaignId, 'party'),
            turns: turns ?? turnsOf(authorOf(seated, userId), input),
          },
          SCENE_BUDGET,
        ),
      };
    },
  };
}
