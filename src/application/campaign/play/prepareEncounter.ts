import { foesToPlace } from '../../../domain/board/encounter/foesToPlace';
import { type PersonOfStory, peopleToPlace } from '../../../domain/board/encounter/peopleToPlace';
import { pieceToken, placeCast } from '../../../domain/board/encounter/placePieces';
import type { DossierFoe } from '../../../domain/campaign/dossier/Dossier';
import type { MonsterIndexEntry } from '../../../domain/rules/RuleProfile';
import type { BoardGateway } from '../../board/BoardGateway';
import { boardFailureMessage } from '../../board/boardMessages';
import type { BringOutcome } from './bringGroup';
import {
  ENCOUNTER_NOT_HERE_MESSAGE,
  ENCOUNTER_READY_MESSAGE,
  encounterMessage,
} from './encounterMessages';

export type EncounterToPrepare = {
  foeList: readonly DossierFoe[];
  /** The names of the people who are there with them. */
  people?: readonly PersonOfStory[];
  /** What the place is called: a room of the map with that name is where the foes stand. */
  placeName: string;
  /** The map of the game master's library the place is drawn on. */
  mapId: string;
};

/** What to tell the game master; `placed` is how many pieces went onto the board. */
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
 * Puts the foes of an encounter on a board, hidden, and the people who are there, where `placeCast` chooses. The tokens of a creature
 * that the board already holds count towards the encounter, so asking twice puts nothing twice. What does
 * not fit is said, never dropped. With no `boardId` the board is the one the table is on, if it is the
 * one made from the map of the place.
 */
export async function prepareEncounter(
  board: BoardGateway,
  campaignId: string,
  { foeList, people = [], placeName, mapId }: EncounterToPrepare,
  monsters: readonly MonsterIndexEntry[],
  boardId?: string,
): Promise<PrepareOutcome> {
  const target = boardId ?? (await boardOfPlace(board, campaignId, mapId));
  if (target === null) return { ok: false, message: ENCOUNTER_NOT_HERE_MESSAGE, placed: 0 };
  const view = await board.viewAs({ boardId: target, viewer: 'gm' });
  if (!view.ok) return { ok: false, message: boardFailureMessage(view), placed: 0 };
  const { map, tokens, version } = view.value;

  const { wanted: foes, unknown } = foesToPlace(foeList, tokens, monsters);
  const absent = peopleToPlace(people, [...tokens, ...foes]);
  if (foes.length + absent.length === 0) {
    return unknown.length === 0
      ? { ok: true, message: ENCOUNTER_READY_MESSAGE, placed: 0 }
      : { ok: false, message: encounterMessage([], [], unknown), placed: 0 };
  }
  const foesLurk = foeList.length > 0;
  const plan = placeCast(map, tokens, { name: placeName, foes, people: absent, foesLurk });
  if (plan.placed.length === 0) {
    return { ok: false, message: encounterMessage([], plan.left, unknown), placed: 0 };
  }
  const put = await board.placeMany({
    boardId: target,
    version,
    tokens: plan.placed.map((piece) => pieceToken(piece, foesLurk)),
  });
  if (!put.ok) return { ok: false, message: boardFailureMessage(put), placed: 0 };
  return {
    ok: true,
    message: encounterMessage(plan.placed, plan.left, unknown),
    placed: plan.placed.length,
  };
}

/**
 * With the AI as game master, nobody puts its foes or its people on the board: when the table has just made the
 * board of a place, they are put on it, once the group has crossed so that the foes keep away from it. A
 * board that was there already is left as it is, for what stands on it may be what is left of a fight.
 */
export async function prepareOnArrival(
  board: BoardGateway,
  campaignId: string,
  arrived: BringOutcome,
  encounter: EncounterToPrepare,
  monsters: readonly MonsterIndexEntry[],
): Promise<BringOutcome> {
  if (!arrived.arrival?.created || (encounter.foeList.length === 0 && !encounter.people?.length)) {
    return arrived;
  }
  const prepared = await prepareEncounter(
    board,
    campaignId,
    encounter,
    monsters,
    arrived.arrival.boardId,
  );
  return { ...arrived, message: `${arrived.message} ${prepared.message}` };
}
