import type { BoardToken } from '../../../domain/board/BoardToken';
import { toMapToken } from '../../../domain/board/BoardToken';
import { type DoorAction, edgeAt, touchesEdge } from '../../../domain/board/doors';
import { type EdgeAddress, horizontalCount, verticalCount } from '../../../domain/board/edges';
import type { DoorState } from '../../../domain/board/GridMap';
import type { ViewAnswer } from '../BoardGateway';
import { edgeSegment } from './edgeSegment';

export type Side = 'up' | 'down' | 'left' | 'right';

/** A door a token stands against, and on which side of it. */
export type NearDoor = { edge: EdgeAddress; state: DoorState; side: Side };

/** The doors that a token touches: the ones it can open or close from where it stands. */
export function nearDoors(view: ViewAnswer, token: BoardToken): NearDoor[] {
  const { map } = view;
  const mapToken = toMapToken(token);
  const found: NearDoor[] = [];
  const scan = (axis: EdgeAddress['axis'], count: number) => {
    for (let index = 0; index < count; index++) {
      const edge = edgeAt(map, { axis, index });
      if (edge?.kind !== 'door' || !touchesEdge(map, mapToken, { axis, index })) continue;
      const { x1, y1 } = edgeSegment(map.width, { axis, index });
      const side: Side =
        axis === 'horizontal' ? (y1 <= token.y ? 'up' : 'down') : x1 <= token.x ? 'left' : 'right';
      found.push({ edge: { axis, index }, state: edge.state, side });
    }
  };
  scan('horizontal', horizontalCount(map.width, map.height));
  scan('vertical', verticalCount(map.width, map.height));
  return found;
}

export type DoorChoice = { ok: true; door: NearDoor } | { ok: false; reason: 'none' | 'which' };

/**
 * The door to work from the keyboard: the only one there is, or among several the one on the side of
 * the last arrow pressed. With several and no arrow that picks one, it asks which.
 */
export function chooseDoor(doors: readonly NearDoor[], facing: Side | null): DoorChoice {
  const [first] = doors;
  if (!first) return { ok: false, reason: 'none' };
  if (doors.length === 1) return { ok: true, door: first };
  const faced = doors.find((door) => door.side === facing);
  return faced ? { ok: true, door: faced } : { ok: false, reason: 'which' };
}

/** What a touch on a door asks of it: an open door closes, and any other opens (a locked one then answers itself). */
export const toggleAction = (state: DoorState): DoorAction => (state === 'open' ? 'close' : 'open');
