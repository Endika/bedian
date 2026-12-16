import { looksForParty } from '../../../domain/board/BoardToken';
import type { BoardGateway } from '../../board/BoardGateway';
import { boardFailureMessage } from '../../board/boardMessages';
import { goToPlace } from '../../board/goToPlace';
import { clampCorner, extentOf, formationOf } from '../../board/table/formation';
import { sendPaste } from '../../board/table/pasteActions';
import { planPaste } from '../../board/table/pastePlan';
import type { DossierRepository } from '../dossier/DossierRepository';
import {
  groupArrivedMessage,
  groupStayedMessage,
  NO_GROUP_MESSAGE,
  NO_ROOM_FOR_GROUP_REASON,
  SCENE_NOT_NOTED_MESSAGE,
} from './playMessages';

/** What to tell the game master after taking the table to a scene. `ok` says the table is on the scene's board now. */
export type BringOutcome = { ok: boolean; message: string };

/**
 * Takes the tokens of the party from the board the table was on to the new one, around its centre, as a
 * cut and paste does: placed there first and taken off the board of origin after, so that a failure
 * leaves the group where it was.
 */
async function crossGroup(gateway: BoardGateway, fromId: string, toId: string): Promise<string> {
  const stayed = (reason: string) => groupStayedMessage(reason);
  const from = await gateway.viewAs({ boardId: fromId, viewer: 'gm' });
  if (!from.ok) return stayed(boardFailureMessage(from));
  const party = from.value.tokens.filter(looksForParty);
  if (party.length === 0) return NO_GROUP_MESSAGE;
  const to = await gateway.viewAs({ boardId: toId, viewer: 'gm' });
  if (!to.ok) return stayed(boardFailureMessage(to));
  const formation = formationOf(party);
  const { width, height } = extentOf(formation);
  const { map } = to.value;
  const centre = {
    x: Math.floor((map.width - width) / 2),
    y: Math.floor((map.height - height) / 2),
  };
  const plan = planPaste(formation, clampCorner(centre, formation, map), map, to.value.tokens);
  if (!plan.ok) return stayed(NO_ROOM_FOR_GROUP_REASON);
  const sent = await sendPaste(gateway, toId, to.value.version, plan.spots, {
    boardId: fromId,
    tokenIds: party.map(({ id }) => id),
  });
  return sent.pasted ? groupArrivedMessage(sent.message) : stayed(sent.message);
}

/** The board the campaign plays on now, or null when it cannot be told or there is none. */
async function boardOfTable(gateway: BoardGateway, campaignId: string): Promise<string | null> {
  const listed = await gateway.listBoards(campaignId);
  return listed.ok ? (listed.value.find((board) => board.active)?.id ?? null) : null;
}

type Deps = { board: BoardGateway; dossiers: DossierRepository };

/**
 * Takes the table to the map of a scene, brings the party along when it was playing on another board, and
 * notes the scene as the one the group is in. The board is made from the map when there is none; nothing is
 * asked of the party if the table was not on a board or is already on this one.
 */
export async function bringGroupToScene(
  { board, dossiers }: Deps,
  campaignId: string,
  sceneId: string,
  mapId: string,
): Promise<BringOutcome> {
  const origin = await boardOfTable(board, campaignId);
  const went = await goToPlace(board, campaignId, mapId);
  if (!went.ok) return { ok: false, message: went.message };
  const crossing =
    origin === null || origin === went.boardId
      ? went.message
      : await crossGroup(board, origin, went.boardId);
  const noted = await dossiers.setCurrentScene(campaignId, sceneId);
  return { ok: true, message: noted.ok ? crossing : `${crossing} ${SCENE_NOT_NOTED_MESSAGE}` };
}
