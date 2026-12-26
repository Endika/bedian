import type { BoardGateway } from './BoardGateway';
import { boardFailureMessage } from './boardMessages';

export type GoToPlaceOutcome =
  { ok: true; boardId: string; created: boolean; message: string } | { ok: false; message: string };

export const WENT_TO_NEW_BOARD_MESSAGE =
  'Hemos preparado el tablero de este lugar y la mesa ya juega en él.';
export const WENT_TO_BOARD_MESSAGE = 'La mesa vuelve al tablero de este lugar.';

/** Players' tables follow by themselves: they read the active board every time they ask. */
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
