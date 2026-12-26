// Generated from src/infrastructure/supabase/readScene.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { SceneView } from '../../application/ai/renderContext.ts';
import { describeDoors, hasDoors } from '../../application/ai/renderDoors.ts';
import { migrateMapData } from '../../application/board/mapCodec.ts';
import type { RollMessage } from '../../application/dice/RollMessage.ts';
import { type BoardToken, looksForParty } from '../../domain/board/BoardToken.ts';
import type { GridMap, PlacedProp } from '../../domain/board/GridMap.ts';
import type { GroundMap } from '../../domain/board/groundRows.ts';
import { isPropKnown, propsOf } from '../../domain/board/props.ts';
import type { Dossier } from '../../domain/campaign/dossier/Dossier.ts';
import type { Character } from '../../domain/character/Character.ts';
import { characterAtTable } from '../../domain/mechanics/homebrewAtTable.ts';
import { standardMechanics } from '../../domain/mechanics/MechanicsRegistry.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type { Concentration } from '../../server/combat/concentration.ts';
import type { RestLedger, RestTableReader } from '../../server/rest/ports.ts';
import type { RuleProfiles } from './ruleProfiles.ts';
import {
  aiCastOf,
  boardRowOf,
  dossierOf,
  failed,
  partyKnows,
  publicRollsOf,
  type ServerSceneApi,
  sheetsOf,
  tokensOf,
} from './sceneTables.ts';
import { concentrationsOf } from './serverConcentrations.ts';
import { homebrewTables, type ServerHomebrewApi } from './serverHomebrewTables.ts';
import { lastingEffectsOf } from './serverLastingEffects.ts';
import { tableSettingsFromRow } from './tableSettingsRow.ts';

/** What the scene reads of the days of a table: the day it is on and who is in the short rest that is open. */
export type RestReader = Pick<RestTableReader & RestLedger, 'day' | 'window'>;

export type SceneReaders = { api: ServerSceneApi; profiles: RuleProfiles; rests: RestReader };

/** Somebody of the party on the board, whether a person or the AI plays them. */
export type Seated = {
  character: Character;
  token: BoardToken;
  companion: boolean;
  /** The spell it keeps up; none for one that concentrates on nothing. */
  concentration?: Concentration | undefined;
};

/** Whether the party has seen or remembers a cell of the map, by index. It is read the first time it is asked for. */
type PartyMemory = () => Promise<(index: number) => boolean>;

export type SceneData = {
  profile: RuleProfile;
  table: NonNullable<ReturnType<typeof tableSettingsFromRow>>;
  dossier: Dossier | 'unreadable' | null;
  scene: SceneView;
  tokens: BoardToken[];
  map: GroundMap;
  known: PartyMemory;
  seated: Seated[];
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

/** The party on the board: the tokens that bear a sheet of the table, with the character as it plays there. */
async function seatedAt(
  api: ServerSceneApi,
  campaignId: string,
  profile: RuleProfile,
  tokens: readonly BoardToken[],
): Promise<Seated[]> {
  // A copy bears the character of the token it copies, but is nobody of the party.
  const party = tokens.filter(
    (token) => token.side === 'party' && token.characterId !== null && token.copyOf === null,
  );
  const aiCast = await aiCastOf(api, campaignId);
  const sheets = await sheetsOf(
    api,
    campaignId,
    profile.id,
    party.map((token) => token.characterId as string),
  );
  const atTable = await tableReader(api, campaignId, profile, sheets);
  const held = await concentrationsOf(
    api,
    sheets.map(({ id }) => id),
  );
  const characters = new Map(sheets.map((sheet) => [sheet.id, atTable(sheet)]));
  return party.flatMap((token) => {
    const character = characters.get(token.characterId as string);
    return character
      ? [
          {
            character,
            token,
            companion: aiCast.has(character.id),
            concentration: held.find(({ characterId }) => characterId === character.id),
          },
        ]
      : [];
  });
}

function lazily<T>(read: () => Promise<T>): () => Promise<T> {
  let reading: Promise<T> | null = null;
  return () => (reading ??= read());
}

async function propsSeen(
  map: Pick<GridMap, 'width' | 'props'>,
  known: PartyMemory,
): Promise<readonly PlacedProp[]> {
  const props = propsOf(map);
  if (props.length === 0) return props;
  const knows = await known();
  return props.filter((prop) => isPropKnown(prop, map.width, knows));
}

const doorsSeen = async (
  map: Pick<GridMap, 'width' | 'height' | 'edges'>,
  tokens: readonly BoardToken[],
  known: PartyMemory,
): Promise<string> =>
  hasDoors(map) ? describeDoors(map, tokens.filter(looksForParty), await known()) : '';

/** The name of whoever rolled, for those who play a single character. */
const rollersOf = (rolls: readonly RollMessage[], seated: readonly Seated[]) =>
  new Map(
    rolls.flatMap(({ actorId }) => {
      const character = soleCharacterOf(seated, actorId);
      return character === null ? [] : [[actorId, character.name] as const];
    }),
  );

/**
 * Everything both readers of a board share: the snapshot of the map, the tokens, the public rolls
 * and the sheets of the party, or null when the board, the campaign or its profile is not there.
 */
export async function readScene(
  { api, profiles, rests }: SceneReaders,
  campaignId: string,
  boardId: string,
): Promise<SceneData | null> {
  const board = await boardRowOf(api, campaignId, boardId);
  if (!board?.campaigns) return null;
  const profile = await profiles.load(board.campaigns.profile_id);
  if (!profile) return null;
  const table = tableSettingsFromRow(board.campaigns) ?? failed();
  const dossier = await dossierOf(api, campaignId);
  const map = migrateMapData(board.map_snapshot, board.schema_version) ?? failed();
  const known = lazily(() => partyKnows(api, boardId, map));
  const tokens = await tokensOf(api, boardId);
  const rolls = await publicRollsOf(api, campaignId);
  const seated = await seatedAt(api, campaignId, profile, tokens);
  const resting = await rests.window(campaignId);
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
      props: await propsSeen(map, known),
      doors: await doorsSeen(map, tokens, known),
      kept: (
        await lastingEffectsOf(
          api,
          tokens.map(({ id }) => id),
        )
      ).map(({ casterId, effect: { name, when } }) => ({ casterId, name, when })),
      day: await rests.day(campaignId),
      shortRest: seated
        .filter(({ character }) => resting.includes(character.id))
        .map(({ character }) => character.name),
      rolls,
      rollers: rollersOf(rolls, seated),
    },
  };
}

/** The one character of the person who is not a companion, or null when they have none or several. */
export function soleCharacterOf(seated: readonly Seated[], userId: string): Character | null {
  const own = seated.filter(({ token, companion }) => !companion && token.ownerId === userId);
  return own.length === 1 ? (own[0] as { character: Character }).character : null;
}
