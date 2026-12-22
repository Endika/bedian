import type { Cell, EdgeAddress } from '../../../domain/board/edges';
import { fogBatches } from '../../../domain/board/fog/brush';
import { moveError } from '../../../domain/board/MoveError';
import {
  DEFAULT_DISTANCE_UNIT,
  type DistanceUnit,
  distanceText,
} from '../../../domain/campaign/distanceUnit';
import { leftInTurnMessage, PRONE_TEXT } from '../../combat/combatTexts';
import type { BoardGateway, FogMode, RemoveTokenRequest } from '../BoardGateway';
import { boardFailureMessage } from '../boardMessages';
import { backwardOf, type EdgeStep, forwardOf } from './edgeEditing';
import { type NearDoor, toggleAction } from './nearDoors';
import { type NewPiece, placeRequest } from './pieces';
import type { MovePlan } from './planMove';
import { ROUTE_CLEARED_MESSAGE, ROUTE_SAVED_MESSAGE } from './routeMessages';
import {
  AMBIENT_DONE_MESSAGE,
  doorMessage,
  EDGES_NOTHING_MESSAGE,
  EDGES_OFF_MAP_MESSAGE,
  EDGES_UNSUPPORTED_MESSAGE,
  edgesDoneMessage,
  edgesUndoneMessage,
  FOG_OUTDATED_MESSAGE,
  FOG_PARTIAL_MESSAGE,
  fogDoneMessage,
  movedMessage,
  NO_ROUTE_MESSAGE,
  placedFreelyMessage,
  placedMessage,
  REVEAL_UNSUPPORTED_MESSAGE,
  revealMessage,
  UNDO_STALE_MESSAGE,
  undoneMessage,
} from './tableMessages';
import type { ServerCommand } from './tokenMenu';
import type { UndoPlan } from './undo';

/** What the table tells the person about an action, and whether it must ask the server for the board again. */
export type Outcome = {
  message: string;
  reload: boolean;
  /** The version of the board after something the server accepted: a move, a door, a piece placed or changed. */
  version?: number;
  /** The server took what was asked, though the board did not change and there is nothing to load again. */
  done?: true;
};

/** Failures that mean that what the screen shows is no longer the board. */
export const OUT_OF_DATE = new Set(['stale_version', 'token_not_found', 'not_a_secret_door']);

/** The words for a drop that leads nowhere; `unit` is what a distance is told in. */
export function refusalOf(
  plan: Extract<MovePlan, { kind: 'blocked' | 'far' | 'prone' }>,
  unit: DistanceUnit = DEFAULT_DISTANCE_UNIT,
): string {
  if (plan.kind === 'blocked') return NO_ROUTE_MESSAGE;
  if (plan.kind === 'prone') return PRONE_TEXT;
  return plan.left === undefined
    ? moveError('too_far', 0).message
    : leftInTurnMessage(distanceText(plan.left, unit));
}

/** Sends the walk of a token, judged against `version` of the board, to the server and says how it went; the screen shows nothing of it until the board is loaded again. */
export async function sendMove(
  gateway: BoardGateway,
  boardId: string,
  version: number,
  tokenId: string,
  path: readonly Cell[],
  mover: string | null,
  unit: DistanceUnit,
  free = false,
): Promise<Outcome> {
  const reply = await gateway.move({ boardId, tokenId, path, version, ...(free ? { free } : {}) });
  return reply.ok
    ? {
        message: free ? placedFreelyMessage(mover) : movedMessage(reply.value.cost, mover, unit),
        reload: true,
        version: reply.value.version,
      }
    : { message: boardFailureMessage(reply), reload: OUT_OF_DATE.has(reply.error) };
}

/** Sets the townsfolk walking, judged against `version`, and says how it went. */
export async function sendAmbient(
  gateway: BoardGateway,
  boardId: string,
  version: number,
): Promise<Outcome> {
  const reply = await gateway.ambient({ boardId, version });
  return reply.ok
    ? { message: AMBIENT_DONE_MESSAGE, reload: true, version: reply.value.version }
    : { message: boardFailureMessage(reply), reload: OUT_OF_DATE.has(reply.error) };
}

/** Sets the route a patrol walks, or takes it away when it is empty, and says how it went. */
export async function sendRoute(
  gateway: BoardGateway,
  boardId: string,
  tokenId: string,
  route: readonly Cell[],
): Promise<Outcome> {
  const reply = await gateway.setRoute({
    boardId,
    tokenId,
    route: route.length === 0 ? null : route,
  });
  return reply.ok
    ? {
        message: route.length === 0 ? ROUTE_CLEARED_MESSAGE : ROUTE_SAVED_MESSAGE,
        reload: false,
        done: true,
      }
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
    ? { message: doorMessage(reply.value.state), reload: true, version: reply.value.version }
    : { message: boardFailureMessage(reply), reload: OUT_OF_DATE.has(reply.error) };
}

/**
 * Finds the secret door, and opens it as well if asked, and says how it went. The game master does this
 * with a choice, not a toggle, so the action is not drawn from the door's state.
 */
export async function sendReveal(
  gateway: BoardGateway,
  boardId: string,
  edge: EdgeAddress,
  open: boolean,
): Promise<Outcome> {
  const reply = await gateway.door({ boardId, edge, action: open ? 'reveal_open' : 'reveal' });
  if (reply.ok) {
    return {
      message: revealMessage(open, reply.value.state),
      reload: true,
      version: reply.value.version,
    };
  }
  return {
    message:
      reply.error === 'invalid_request' ? REVEAL_UNSUPPORTED_MESSAGE : boardFailureMessage(reply),
    reload: OUT_OF_DATE.has(reply.error),
  };
}

/** Puts a new piece on the board, judged against `version`, and says how it went. */
export async function sendPlace(
  gateway: BoardGateway,
  boardId: string,
  version: number,
  piece: NewPiece,
  at: Cell,
): Promise<Outcome> {
  const reply = await gateway.place(placeRequest(boardId, version, piece, at));
  return reply.ok
    ? { message: placedMessage(piece.label), reload: true, version: reply.value.version }
    : { message: boardFailureMessage(reply), reload: OUT_OF_DATE.has(reply.error) };
}

/** The request that an entry of the menu of a token makes to the server. */
function ask(gateway: BoardGateway, request: RemoveTokenRequest, command: ServerCommand) {
  switch (command.kind) {
    case 'patch':
      return gateway.patch({ ...request, ...command.patch });
    case 'copy':
      return gateway.copy({ ...request, count: command.count });
    case 'removeCopies':
      return gateway.removeCopies(request);
    case 'disguise':
      return gateway.disguise({
        ...request,
        label: command.label,
        side: command.side,
        portrait: command.portrait,
      });
    case 'reveal':
      return gateway.reveal(request);
    case 'remove':
      return gateway.remove(request);
    case 'bars':
      return gateway.setBars({ ...request, bars: command.bars });
    case 'border':
      return gateway.setBorder({ ...request, color: command.color });
    case 'noticeDc':
      return gateway.setNoticeDc({ ...request, dc: command.dc });
  }
}

/** Changes or takes away a token as one entry of its menu says, judged against `version`, and says how it went. */
export async function sendChange(
  gateway: BoardGateway,
  boardId: string,
  version: number,
  tokenId: string,
  command: ServerCommand,
): Promise<Outcome> {
  const reply = await ask(gateway, { boardId, version, tokenId }, command);
  return reply.ok
    ? { message: command.done, reload: true, version: reply.value.version }
    : { message: boardFailureMessage(reply), reload: OUT_OF_DATE.has(reply.error) };
}

/**
 * Sends the walk back that `plan` works out, against the version it was made for, and says how it went.
 * A board that changed since is refused, and the message says that it can no longer be undone.
 */
export async function sendUndo(
  gateway: BoardGateway,
  boardId: string,
  plan: Extract<UndoPlan, { ok: true }>,
): Promise<Outcome> {
  const reply = await gateway.move({
    boardId,
    tokenId: plan.token.id,
    path: plan.path,
    version: plan.version,
  });
  if (reply.ok) {
    return {
      message: undoneMessage(plan.token.label),
      reload: true,
      version: reply.value.version,
    };
  }
  return {
    message: reply.error === 'stale_version' ? UNDO_STALE_MESSAGE : boardFailureMessage(reply),
    reload: OUT_OF_DATE.has(reply.error),
  };
}

/**
 * Covers or reveals the cells of a stroke, judged against `version` and, for what does not fit in one
 * request, the version each answer gives. It stops at the first refusal; a stroke that was only
 * applied in part says so.
 */
export async function sendFog(
  gateway: BoardGateway,
  boardId: string,
  version: number,
  cells: readonly Cell[],
  mode: FogMode,
): Promise<Outcome> {
  let current = version;
  let applied = 0;
  for (const batch of fogBatches(cells)) {
    const reply = await gateway.fog({ boardId, version: current, cells: batch, mode });
    if (!reply.ok) {
      const message =
        reply.error === 'not_found' ? FOG_OUTDATED_MESSAGE : boardFailureMessage(reply);
      return {
        message: applied > 0 ? `${message} ${FOG_PARTIAL_MESSAGE}` : message,
        reload: applied > 0 || OUT_OF_DATE.has(reply.error),
        ...(applied > 0 ? { version: current } : {}),
      };
    }
    current = reply.value.version;
    applied += batch.length;
  }
  return { message: fogDoneMessage(mode, applied), reload: true, version: current };
}

const EDGES_FAILURES: Readonly<Record<string, string>> = {
  not_found: EDGES_UNSUPPORTED_MESSAGE,
  out_of_bounds: EDGES_OFF_MAP_MESSAGE,
};

/**
 * Sends a batch of edges, judged against `version`, or its inverse to undo it, and says how it went. An
 * undo refused for a version says that the batch can no longer be undone, as an undone move does.
 */
export async function sendEdges(
  gateway: BoardGateway,
  boardId: string,
  version: number,
  steps: readonly EdgeStep[],
  direction: 'make' | 'undo',
): Promise<Outcome> {
  const changes = direction === 'make' ? forwardOf(steps) : backwardOf(steps);
  const reply = await gateway.edges({ boardId, version, changes });
  if (reply.ok) {
    const { changed, version: next } = reply.value;
    if (changed === 0) return { message: EDGES_NOTHING_MESSAGE, reload: false, version: next };
    const message = direction === 'make' ? edgesDoneMessage(changed) : edgesUndoneMessage(changed);
    return { message, reload: true, version: next };
  }
  const stale = direction === 'undo' && reply.error === 'stale_version';
  return {
    message: stale
      ? UNDO_STALE_MESSAGE
      : (EDGES_FAILURES[reply.error] ?? boardFailureMessage(reply)),
    reload: OUT_OF_DATE.has(reply.error),
  };
}
