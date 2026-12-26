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
  people?: readonly PersonOfStory[];
  /** The foes stand in the map room of that name. */
  placeName: string;
  mapId: string;
};

export type PrepareOutcome = { ok: boolean; message: string; placed: number };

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
 * Foes hidden. Tokens already there count, so asking twice duplicates nothing; what does not fit is
 * said, never dropped. No `boardId`: the table's board, if made from the place's map.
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
 * Only with an AI game master and a board just made, after the group crosses so foes keep away. An
 * existing board may hold what is left of a fight.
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
