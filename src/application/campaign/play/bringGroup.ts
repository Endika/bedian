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

/** `ok`: the table is on the board now; `arrival` is set for a trip to a map. */
export type BringOutcome = {
  ok: boolean;
  message: string;
  arrival?: { boardId: string; created: boolean };
};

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

async function boardOfGroup(board: BoardGateway, campaignId: string): Promise<string | undefined> {
  const listed = await board.listBoards(campaignId);
  return listed.ok ? listed.value.find(({ active }) => active)?.id : undefined;
}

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

/** `noted`: the scene is on record as the group's. */
export type SceneOutcome = BringOutcome & { noted: boolean };

/**
 * `sceneId` null is no scene, as on a board made up at the table. A failure is told and does not
 * undo the trip.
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
