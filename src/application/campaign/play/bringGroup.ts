import type { BoardGateway } from '../../board/BoardGateway';
import { boardFailureMessage } from '../../board/boardMessages';
import { goToPlace } from '../../board/goToPlace';
import type { DossierRepository } from '../dossier/DossierRepository';
import {
  groupArrivedMessage,
  groupStayedMessage,
  NO_GROUP_MESSAGE,
  SCENE_NOT_NOTED_MESSAGE,
} from './playMessages';

/**
 * What to tell the game master after taking the table to a board. `ok` says the table is on it now; `arrival`
 * says which board that is and whether the trip made it, for a trip to a map.
 */
export type BringOutcome = {
  ok: boolean;
  message: string;
  arrival?: { boardId: string; created: boolean };
};

/**
 * Brings the party to a board the table is on already. The server moves the tokens in one step, so a failure
 * leaves the group where it was. With no party on any board the cast is put on the board instead; a table
 * with nobody to bring is told so, which is also what a group that already stands there looks like.
 */
async function crossGroup(
  board: BoardGateway,
  boardId: string,
  fromBoardId: string | undefined,
  companionIds?: readonly string[],
): Promise<BringOutcome> {
  const view = await board.viewAs({ boardId, viewer: 'gm' });
  if (!view.ok) return { ok: true, message: groupStayedMessage(boardFailureMessage(view)) };
  const moved = await board.transfer(
    boardId,
    view.value.version,
    fromBoardId === boardId ? undefined : fromBoardId,
    companionIds,
  );
  if (moved.ok) {
    return { ok: true, message: groupArrivedMessage(moved.value.moved, moved.value.elsewhere) };
  }
  if (moved.error === 'no_party') return gatherCast(board, boardId, view.value.version);
  return { ok: true, message: groupStayedMessage(boardFailureMessage(moved)) };
}

/** Puts the cast of the campaign on the board when no board holds a party yet. */
async function gatherCast(
  board: BoardGateway,
  boardId: string,
  version: number,
): Promise<BringOutcome> {
  const gathered = await board.gather(boardId, version);
  if (gathered.ok) return { ok: true, message: groupArrivedMessage(gathered.value.placed) };
  return {
    ok: true,
    message:
      gathered.error === 'nobody_to_gather'
        ? NO_GROUP_MESSAGE
        : groupStayedMessage(boardFailureMessage(gathered)),
  };
}

/** The board the group is on before the table moves: the one the campaign plays on, if it can be told. */
async function boardOfGroup(board: BoardGateway, campaignId: string): Promise<string | undefined> {
  const listed = await board.listBoards(campaignId);
  return listed.ok ? listed.value.find(({ active }) => active)?.id : undefined;
}

/** Takes the table to the board made from a map, which is made if there is none, and brings the party along. */
export async function bringGroupToMap(
  board: BoardGateway,
  campaignId: string,
  mapId: string,
  companionIds?: readonly string[],
): Promise<BringOutcome> {
  const origin = await boardOfGroup(board, campaignId);
  const went = await goToPlace(board, campaignId, mapId);
  if (!went.ok) return { ok: false, message: went.message };
  return {
    ...(await crossGroup(board, went.boardId, origin, companionIds)),
    arrival: { boardId: went.boardId, created: went.created },
  };
}

/** Takes the table to a board of the campaign and brings the party along. */
export async function bringGroupToBoard(
  board: BoardGateway,
  campaignId: string,
  boardId: string,
): Promise<BringOutcome> {
  const origin = await boardOfGroup(board, campaignId);
  const activated = await board.activate(boardId);
  return activated.ok
    ? crossGroup(board, boardId, origin)
    : { ok: false, message: boardFailureMessage(activated) };
}

/** As `BringOutcome`, and whether the scene is on record as the one the group is in. */
export type SceneOutcome = BringOutcome & { noted: boolean };

/**
 * Notes which scene of the dossier the group is in once the table has gone: `sceneId` null says it is in
 * none, as it is on a board made up at the table. A failure to note it is said and does not undo the trip.
 */
export async function noteScene(
  dossiers: DossierRepository,
  campaignId: string,
  sceneId: string | null,
  outcome: BringOutcome,
): Promise<SceneOutcome> {
  if (!outcome.ok) return { ...outcome, noted: false };
  const noted = await dossiers.setCurrentScene(campaignId, sceneId);
  return noted.ok
    ? { ...outcome, noted: true }
    : { ...outcome, message: `${outcome.message} ${SCENE_NOT_NOTED_MESSAGE}`, noted: false };
}
