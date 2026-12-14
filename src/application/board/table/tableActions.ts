import type { Cell } from '../../../domain/board/edges';
import { moveError } from '../../../domain/board/MoveError';
import type { BoardGateway } from '../BoardGateway';
import { boardFailureMessage } from '../boardMessages';
import { type NearDoor, toggleAction } from './nearDoors';
import type { MovePlan } from './planMove';
import { doorMessage, movedMessage, NO_ROUTE_MESSAGE } from './tableMessages';

/** What the table tells the person about an action, and whether it must ask the server for the board again. */
export type Outcome = { message: string; reload: boolean };

/** Failures that mean that what the screen shows is no longer the board. */
const OUT_OF_DATE = new Set(['stale_version', 'token_not_found']);

/** The words for a drop that leads nowhere. */
export function refusalOf(plan: Extract<MovePlan, { kind: 'blocked' | 'far' }>): string {
  return plan.kind === 'blocked' ? NO_ROUTE_MESSAGE : moveError('too_far', 0).message;
}

/** Sends the walk of a token, judged against `version` of the board, to the server and says how it went; the screen shows nothing of it until the board is loaded again. */
export async function sendMove(
  gateway: BoardGateway,
  boardId: string,
  version: number,
  tokenId: string,
  path: readonly Cell[],
  mover: string | null,
): Promise<Outcome> {
  const reply = await gateway.move({ boardId, tokenId, path, version });
  return reply.ok
    ? { message: movedMessage(reply.value.cost, mover), reload: true }
    : { message: boardFailureMessage(reply), reload: OUT_OF_DATE.has(reply.error) };
}

/** Opens or closes a door, as its state asks, and says how it went. */
export async function sendDoor(
  gateway: BoardGateway,
  boardId: string,
  door: Pick<NearDoor, 'edge' | 'state'>,
): Promise<Outcome> {
  const reply = await gateway.door({ boardId, edge: door.edge, action: toggleAction(door.state) });
  return reply.ok
    ? { message: doorMessage(reply.value.state), reload: true }
    : { message: boardFailureMessage(reply), reload: OUT_OF_DATE.has(reply.error) };
}
