// Generated from src/infrastructure/supabase/serverSceneSource.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { buildContext, type ContextBudget } from '../../application/ai/buildContext.ts';
import { buildCompanionContext } from '../../application/ai/companionInstructions.ts';
import { speaksOf } from '../../application/ai/creatureTongue.ts';
import { placedAmbientOf, renderAmbient } from '../../application/ai/renderAmbient.ts';
import { describeDoors } from '../../application/ai/renderDoors.ts';
import { describeGround } from '../../application/ai/renderGround.ts';
import type { PartyMember } from '../../application/ai/renderParty.ts';
import { describeRooms } from '../../application/ai/renderRooms.ts';
import type { Turn } from '../../application/ai/renderTurns.ts';
import type { FoundView } from '../../application/ai/SceneView.ts';
import { readySpells } from '../../application/character/castSpell.ts';
import type { AmbientScript } from '../../domain/ambient/AmbientScript.ts';
import {
  type BoardToken,
  isShownToPlayers,
  looksForParty,
  mayBeVoiced,
  shownFace,
  shownToPlayers,
} from '../../domain/board/BoardToken.ts';
import type { CompanionSceneSource } from '../../server/ai/companionPorts.ts';
import type { SceneSource } from '../../server/ai/gmPorts.ts';
import type { FoundReader } from '../../server/board/aiFound.ts';
import type { RoomsReader } from '../../server/board/aiRooms.ts';
import { scriptsOn } from '../../server/board/localScripts.ts';
import type { CombatReader } from '../../server/combat/sceneReader.ts';
import { readScene, type SceneReaders, type Seated, soleCharacterOf } from './readScene.ts';
import { createSessionMemory } from './serverSessionMemory.ts';
import { createServerTownsfolk } from './serverTownsfolk.ts';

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

type SceneDeps = SceneReaders & { combat: CombatReader; found: FoundReader };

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

const partyOf = (seated: readonly Seated[]): PartyMember[] =>
  seated.map(({ character, token, companion, concentration }) => ({
    character,
    tokenId: token.id,
    companion,
    exhaustion: token.exhaustion,
    concentration,
  }));

/** Who speaks a turn: the name of the one character of the person, or a neutral label when they have none or several. */
const authorOf = (seated: readonly Seated[], userId: string): string =>
  soleCharacterOf(seated, userId)?.name ?? UNNAMED_AUTHOR;

const turnsOf = (author: string, input: string | null): Turn[] =>
  input === null ? [] : [{ author, text: input }];

/**
 * The scene of a board as the game master reads it: the snapshot of the map, the tokens, the public
 * rolls and the sheets of the party, which a player is shown too, and the dossier of the campaign,
 * which only the game master is, and the background characters in sight with the script each plays. The
 * location is the name of the board. The names of the rooms come from the whole map, and only the game master is told them. The summaries of the sessions before are the ones for the game master,
 * read only when the table has sessions.
 */
export function createServerSceneSource({
  ambientScripts,
  combat,
  found,
  rooms: roomsAt,
  ...readers
}: SceneDeps & { rooms: RoomsReader; ambientScripts: readonly AmbientScript[] }): SceneSource {
  const memory = createSessionMemory(readers.api);
  const townsfolk = createServerTownsfolk(readers.api);
  return {
    async load({ campaignId, boardId, userId, input, turns: given }) {
      const data = await readScene(readers, campaignId, boardId);
      if (!data) return null;
      const { profile, table, dossier, scene, tokens, seated, map } = data;
      const turns = given ?? turnsOf(authorOf(seated, userId), input);
      const rooms = await roomsAt(boardId);
      const walking = tokens.filter(looksForParty);
      const knows = rooms.length > 0 && (await data.known());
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
              away: tokens.filter(
                (token) => token.side === 'neutral' && !token.hidden && !token.visibleToParty,
              ),
              found: await foundBy(found, boardId, walking),
              ...(knows && {
                rooms: describeRooms(map, rooms, walking, knows),
                doors: describeDoors(map, walking, knows, rooms),
              }),
              ground: describeGround(map, shownAnchors(tokens), () => true),
            },
            ambient: renderAmbient(
              await scriptsOn(ambientScripts, townsfolk, campaignId, tokens),
              placedAmbientOf(tokens),
            ),
            combat: await combat.read(campaignId, 'gm'),
            turns,
          },
          SCENE_BUDGET,
        ),
        names: labelsOf(tokens),
        gmMode: table.gmMode,
        sparesFallen: table.playMode !== 'heroe',
        // The game master gives voice to what the party sees, never to a player character, a companion or a creature that cannot speak.
        speakerIds: tokens
          .filter((t) => mayBeVoiced(t, speaksOf(t, profile.monsters)))
          .map((t) => t.id),
        hiddenSpeakerIds: tokens
          .filter(
            (t) => t.hidden && mayBeVoiced({ ...t, hidden: false }, speaksOf(t, profile.monsters)),
          )
          .map((t) => t.id),
        unseenSpeakerIds: tokens
          .filter(
            (t) =>
              !t.visibleToParty &&
              mayBeVoiced({ ...t, visibleToParty: true }, speaksOf(t, profile.monsters)),
          )
          .map((t) => t.id),
      };
    },
  };
}

const labelsOf = (
  tokens: readonly { id: string; label: string }[],
): Readonly<Record<string, string>> =>
  Object.fromEntries(tokens.map(({ id, label }) => [id, label]));

/**
 * The scene of a board as one AI companion reads it: what the party sees, without the dossier, and
 * under the instructions, the sheet and the stored personality of that companion. The character must
 * sit in an `ai` seat of the campaign and have its token on the board, or there is no such companion.
 */
export function createServerCompanionSceneSource({
  combat,
  found,
  ...readers
}: SceneDeps): CompanionSceneSource {
  const memory = createSessionMemory(readers.api);
  return {
    async load({ campaignId, boardId, userId, companionId, input, turns }) {
      const data = await readScene(readers, campaignId, boardId);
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
        cantrips: readySpells(self.character, profile)
          .filter(({ level }) => level === 0)
          .map(({ id }) => id),
        names: labelsOf(scene.tokens),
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
