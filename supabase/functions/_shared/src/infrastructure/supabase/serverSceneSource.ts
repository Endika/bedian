// Generated from src/infrastructure/supabase/serverSceneSource.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { buildContext, type ContextBudget } from '../../application/ai/buildContext.ts';
import { buildCompanionContext } from '../../application/ai/companionInstructions.ts';
import { speaksOf } from '../../application/ai/creatureTongue.ts';
import { placedAmbientOf, renderAmbient } from '../../application/ai/renderAmbient.ts';
import { describeChasms } from '../../application/ai/renderChasms.ts';
import { describeDoors } from '../../application/ai/renderDoors.ts';
import { describeGround } from '../../application/ai/renderGround.ts';
import type { PartyMember } from '../../application/ai/renderParty.ts';
import { describeRooms } from '../../application/ai/renderRooms.ts';
import type { Turn } from '../../application/ai/renderTurns.ts';
import type { FoundView } from '../../application/ai/SceneView.ts';
import { readySpells } from '../../application/character/castSpell.ts';
import { directSpells } from '../../application/character/directSpell.ts';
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

/** The newest is always whole; older ones are dropped when they do not fit. */
const SUMMARIES_TOKENS = 4_500;

/** Priced to stay under the 50 000 micro-USD of a call (`DEFAULT_TURN_LIMITS`). */
export const SCENE_BUDGET: ContextBudget = {
  turns: 4_000,
  summaries: SUMMARIES_TOKENS,
  total: 16_000,
};

export const UNNAMED_AUTHOR = 'Jugador';

type SceneDeps = SceneReaders & { combat: CombatReader; found: FoundReader };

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

/** Never a hidden creature. */
const shownAnchors = (tokens: readonly BoardToken[]): BoardToken[] =>
  tokens.filter(isShownToPlayers);

const partyOf = (
  seated: readonly Seated[],
  healing?: Awaited<ReturnType<CombatReader['healing']>>,
): PartyMember[] =>
  seated.map(({ character, token, companion, concentration }) => ({
    character,
    tokenId: token.id,
    companion,
    exhaustion: token.exhaustion,
    concentration,
    healing: healing?.get(token.id),
  }));

const authorOf = (seated: readonly Seated[], userId: string): string =>
  soleCharacterOf(seated, userId)?.name ?? UNNAMED_AUTHOR;

const turnsOf = (author: string, input: string | null): Turn[] =>
  input === null ? [] : [{ author, text: input }];

/** What players see plus GM-only data: the dossier, room names and the GM's session summaries. */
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
      const fight = await combat.read(campaignId, 'gm');
      const healing = fight
        ? undefined
        : await combat.healing(
            { campaignId, profileId: profile.id },
            seated.map(({ token }) => token),
          );
      return {
        blocks: buildContext(
          {
            profile,
            table,
            dossier,
            party: partyOf(seated, healing),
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
              ...(map.floor.includes('chasm') && {
                chasms: describeChasms(map, walking, await data.known()),
              }),
            },
            ambient: renderAmbient(
              await scriptsOn(ambientScripts, townsfolk, campaignId, tokens),
              placedAmbientOf(tokens),
            ),
            combat: fight,
            turns,
          },
          SCENE_BUDGET,
        ),
        names: labelsOf(tokens),
        gmMode: table.gmMode,
        sparesFallen: table.playMode !== 'heroe',
        // Never a player character, a companion or a creature that cannot speak.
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

/** Null unless the character sits in an `ai` seat and has its token on the board. */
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
      // A companion reads the scene as players do, without GM secrets.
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
      const whole = directSpells(self.character, profile).map(({ id }) => id);
      return {
        tokenId: self.token.id,
        characterId: companionId,
        cantrips: readySpells(self.character, profile)
          .filter(({ id, level }) => level === 0 && !whole.includes(id))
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
