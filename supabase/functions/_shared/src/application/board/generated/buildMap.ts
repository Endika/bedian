// Generated from src/application/board/generated/buildMap.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { assertGridMap } from '../../../domain/board/assertGridMap.ts';
import { edgeBetween, horizontalIndex, verticalIndex } from '../../../domain/board/edges.ts';
import {
  type Edge,
  type GridMap,
  type Light,
  MIN_SIDE,
  type Terrain,
  type Zone,
} from '../../../domain/board/GridMap.ts';
import type { PlanLight, PlanRoom, RoomPlan } from '../../../domain/board/plan/RoomPlan.ts';
import { sharedWall } from '../../../domain/board/plan/sharedWall.ts';
import { blankMap } from '../editor/blankMap.ts';
import { LIGHT_PRESETS } from '../editor/entities.ts';

const WALL: Edge = { kind: 'wall' };
const NONE: Edge = { kind: 'none' };
const MARGIN = 1;
const NO_ROOM = -1;

const lightOf = (
  { room, kind, at }: PlanLight,
  rooms: readonly PlanRoom[],
  newId: () => string,
): Light => {
  const place = rooms.find((candidate) => candidate.id === room) as PlanRoom;
  const preset = LIGHT_PRESETS.find(
    (candidate) => candidate.id === kind,
  ) as (typeof LIGHT_PRESETS)[number];
  return {
    id: newId(),
    x: at?.x ?? place.x + Math.floor((place.width - 1) / 2),
    y: at?.y ?? place.y + Math.floor((place.height - 1) / 2),
    brightFeet: preset.brightFeet,
    dimFeet: preset.dimFeet,
    color: preset.color,
    flicker: preset.flicker,
    tokenId: null,
  };
};

/**
 * The map of a plan, worked out and not drawn: the plan is moved to leave a cell of margin, the
 * floor of every room is normal terrain and the rest solid rock, every border between a room and
 * anything else is a wall, and each door takes the middle of the wall its two rooms share. A room
 * is a zone of its own with its name, and a light stands in its room. The map is checked with the
 * rules of every map, so what comes out is one the editor opens.
 */
export function buildMapFromPlan(plan: RoomPlan, newId: () => string): GridMap {
  const left = Math.min(...plan.rooms.map((room) => room.x)) - MARGIN;
  const top = Math.min(...plan.rooms.map((room) => room.y)) - MARGIN;
  const rooms = plan.rooms.map((room) => ({ ...room, x: room.x - left, y: room.y - top }));
  const lights = plan.lights.map(({ room, kind, at }) => ({
    room,
    kind,
    at: at && { x: at.x - left, y: at.y - top },
  }));
  const width = Math.max(MIN_SIDE, ...rooms.map((room) => room.x + room.width + MARGIN));
  const height = Math.max(MIN_SIDE, ...rooms.map((room) => room.y + room.height + MARGIN));

  const owner: number[] = Array.from({ length: width * height }, () => NO_ROOM);
  rooms.forEach((room, index) => {
    for (let y = room.y; y < room.y + room.height; y++) {
      for (let x = room.x; x < room.x + room.width; x++) owner[y * width + x] = index;
    }
  });
  // The margin leaves the first and last row and column empty, so a cell beside the map reads the same as one outside it.
  const ownerAt = (x: number, y: number): number => owner[y * width + x] ?? NO_ROOM;
  const border = (a: number, b: number): Edge => (a === b ? NONE : WALL);

  const blank = blankMap(width, height);
  const horizontal: Edge[] = [...blank.edges.horizontal];
  const vertical: Edge[] = [...blank.edges.vertical];
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x < width; x++) {
      horizontal[horizontalIndex(width, x, y)] = border(ownerAt(x, y - 1), ownerAt(x, y));
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x <= width; x++) {
      vertical[verticalIndex(width, x, y)] = border(ownerAt(x - 1, y), ownerAt(x, y));
    }
  }
  for (const { from, to, state } of plan.doors) {
    const walls = sharedWall(
      rooms.find((room) => room.id === from) as PlanRoom,
      rooms.find((room) => room.id === to) as PlanRoom,
    );
    const { a, b } = walls[Math.floor((walls.length - 1) / 2)] as (typeof walls)[number];
    const { axis, index } = edgeBetween(width, height, a, b) as NonNullable<
      ReturnType<typeof edgeBetween>
    >;
    (axis === 'horizontal' ? horizontal : vertical)[index] = { kind: 'door', state };
  }

  const zones: Zone[] = rooms.map((room, index) => ({
    id: newId(),
    kind: 'area',
    name: room.name,
    dc: null,
    skillId: null,
    cells: owner.flatMap((who, cell) => (who === index ? [cell] : [])),
  }));
  const map: GridMap = {
    ...blank,
    edges: { horizontal, vertical },
    terrain: owner.map((who): Terrain => (who === NO_ROOM ? 'impassable' : 'normal')),
    zones,
    lights: lights.map((light) => lightOf(light, rooms, newId)),
    ambientLight: plan.ambientLight,
  };
  assertGridMap(map);
  return map;
}
