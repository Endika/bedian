import type { BoardGateway } from './BoardGateway';
import { boardFailureMessage } from './boardMessages';

/** What to tell the game master after asking to go to a place: the board the table is on now, or why not. */
export type GoToPlaceOutcome =
  | { ok: true; boardId: string; created: boolean; message: string }
  | { ok: false; message: string };

export const WENT_TO_NEW_BOARD_MESSAGE =
  'Hemos preparado el tablero de este lugar y la mesa ya juega en él.';
export const WENT_TO_BOARD_MESSAGE = 'La mesa vuelve al tablero de este lugar.';

/**
 * Takes the table to the map of a place. The players' table follows by itself: it reads the active board
 * of the campaign every time it asks, so nothing here tells it.
 */
export async function goToPlace(
  board: BoardGateway,
  campaignId: string,
  mapId: string,
): Promise<GoToPlaceOutcome> {
  const reply = await board.goToMap(campaignId, mapId);
  if (!reply.ok) return { ok: false, message: boardFailureMessage(reply) };
  const { boardId, created } = reply.value;
  return {
    ok: true,
    boardId,
    created,
    message: created ? WENT_TO_NEW_BOARD_MESSAGE : WENT_TO_BOARD_MESSAGE,
  };
}
