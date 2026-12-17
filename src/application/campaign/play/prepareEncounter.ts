import { MAX_PASTED_TOKENS } from '../../../domain/board/BoardToken';
import { placeFoes } from '../../../domain/board/encounter/placeFoes';
import type { DossierFoe } from '../../../domain/campaign/dossier/Dossier';
import type { MonsterIndexEntry } from '../../../domain/rules/RuleProfile';
import type { BoardGateway } from '../../board/BoardGateway';
import { boardFailureMessage } from '../../board/boardMessages';
import type { BringOutcome } from './bringGroup';
import { foesToPlace } from './encounterFoes';
import {
  ENCOUNTER_NOT_HERE_MESSAGE,
  ENCOUNTER_READY_MESSAGE,
  encounterMessage,
} from './encounterMessages';

/** The speed a foe walks at on a board when nothing says otherwise: the walking speed of a medium creature in the SRD. */
const FOE_SPEED_FEET = 30;

export type EncounterToPrepare = {
  foeList: readonly DossierFoe[];
  /** What the place is called: a room of the map with that name is where the foes stand. */
  placeName: string;
  /** The map of the game master's library the place is drawn on. */
  mapId: string;
};

/** What to tell the game master; `placed` is how many foes went onto the board. */
export type PrepareOutcome = { ok: boolean; message: string; placed: number };

/** The board the table plays on, if it was made from the map of the place. */
async function boardOfPlace(
  board: BoardGateway,
  campaignId: string,
  mapId: string,
): Promise<string | null> {
  const listed = await board.listBoards(campaignId);
  if (!listed.ok) return null;
  return (
    listed.value.find((summary) => summary.active && summary.sourceMapId === mapId)?.id ?? null
  );
}

/**
 * Puts the foes of an encounter on a board, hidden, where `placeFoes` chooses. The tokens of a creature
 * that the board already holds count towards the encounter, so asking twice puts nothing twice. What does
 * not fit is said, never dropped. With no `boardId` the board is the one the table is on, if it is the
 * one made from the map of the place.
 */
export async function prepareEncounter(
  board: BoardGateway,
  campaignId: string,
  encounter: EncounterToPrepare,
  monsters: readonly MonsterIndexEntry[],
  boardId?: string,
): Promise<PrepareOutcome> {
  const target = boardId ?? (await boardOfPlace(board, campaignId, encounter.mapId));
  if (target === null) return { ok: false, message: ENCOUNTER_NOT_HERE_MESSAGE, placed: 0 };
  const view = await board.viewAs({ boardId: target, viewer: 'gm' });
  if (!view.ok) return { ok: false, message: boardFailureMessage(view), placed: 0 };
  const { map, tokens, version } = view.value;

  const { wanted, unknown } = foesToPlace(encounter.foeList, tokens, monsters);
  if (wanted.length === 0) {
    return unknown.length === 0
      ? { ok: true, message: ENCOUNTER_READY_MESSAGE, placed: 0 }
      : { ok: false, message: encounterMessage([], [], unknown), placed: 0 };
  }
  const plan = placeFoes(map, tokens, wanted.slice(0, MAX_PASTED_TOKENS), encounter.placeName);
  const left = [...plan.left, ...wanted.slice(MAX_PASTED_TOKENS)];
  if (plan.placed.length === 0) {
    return { ok: false, message: encounterMessage([], left, unknown), placed: 0 };
  }
  const put = await board.placeMany({
    boardId: target,
    version,
    tokens: plan.placed.map(({ label, monsterId, category, x, y }) => ({
      label,
      side: 'foe',
      category,
      monsterId,
      x,
      y,
      speedFeet: FOE_SPEED_FEET,
      hidden: true,
    })),
  });
  if (!put.ok) return { ok: false, message: boardFailureMessage(put), placed: 0 };
  return {
    ok: true,
    message: encounterMessage(plan.placed, left, unknown),
    placed: plan.placed.length,
  };
}

/**
 * With the AI as game master, nobody puts its foes on the board: when the table has just made the board of
 * a place, the encounters are put on it, once the group has crossed so that the foes keep away from it. A
 * board that was there already is left as it is, for what stands on it may be what is left of a fight.
 */
export async function prepareOnArrival(
  board: BoardGateway,
  campaignId: string,
  arrived: BringOutcome,
  encounter: EncounterToPrepare,
  monsters: readonly MonsterIndexEntry[],
): Promise<BringOutcome> {
  if (!arrived.arrival?.created || encounter.foeList.length === 0) return arrived;
  const prepared = await prepareEncounter(
    board,
    campaignId,
    encounter,
    monsters,
    arrived.arrival.boardId,
  );
  return { ...arrived, message: `${arrived.message} ${prepared.message}` };
}
