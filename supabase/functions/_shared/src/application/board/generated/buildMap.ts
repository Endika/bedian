// Generated from src/application/board/generated/buildMap.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { assertGridMap } from '../../../domain/board/assertGridMap.ts';
import { type Cell, edgeBetween } from '../../../domain/board/edges.ts';
import {
  type Edge,
  type GridMap,
  type Light,
  type Material,
  MIN_SIDE,
  RULE_OF_MATERIAL,
  SECRET_DOOR_DC,
  SECRET_DOOR_NAME,
  type Terrain,
  type Zone,
} from '../../../domain/board/GridMap.ts';
import { furnishRooms } from '../../../domain/board/plan/furnishRooms.ts';
import { placeSecrets } from '../../../domain/board/plan/placeSecrets.ts';
import type { PlanLight, PlanRoom, RoomPlan } from '../../../domain/board/plan/RoomPlan.ts';
import { sharedWall } from '../../../domain/board/plan/sharedWall.ts';
import { seedOf } from '../../../domain/shared/seedOf.ts';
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
 * floor of every room is normal terrain, or the material of the room with the rule it brings, and the rest solid rock, every border between a room and
 * anything else is a wall, each door takes the middle of the wall its two rooms share, and rooms joined by `none` have no wall between them. A room
 * is a zone of its own with its name, and a light stands in its room. The props of the plan are placed by `furnishRooms`, and a map with none has no `props` key. The map is checked with the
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

  const materialAt = (who: number): Material | null =>
    who === NO_ROOM ? null : (rooms[who] as PlanRoom).material;

  const blank = blankMap(width, height);
  const horizontal: Edge[] = blank.edges.horizontal.map((_, index) => {
    const x = index % width;
    const y = Math.floor(index / width);
    return border(ownerAt(x, y - 1), ownerAt(x, y));
  });
  const vertical: Edge[] = blank.edges.vertical.map((_, index) => {
    const x = index % (width + 1);
    const y = Math.floor(index / (width + 1));
    return border(ownerAt(x - 1, y), ownerAt(x, y));
  });
  const setEdge = (a: Cell, b: Cell, edge: Edge): void => {
    const { axis, index } = edgeBetween(width, height, a, b) as NonNullable<
      ReturnType<typeof edgeBetween>
    >;
    (axis === 'horizontal' ? horizontal : vertical)[index] = edge;
  };
  // Stryker disable next-line ArrayDeclaration: equivalent, an entry that is no cell is in no room
  const doorCells: { x: number; y: number }[] = [];
  const hiddenDoors: number[][] = [];
  for (const { from, to, state, secret } of plan.doors) {
    const walls = sharedWall(
      rooms.find((room) => room.id === from) as PlanRoom,
      rooms.find((room) => room.id === to) as PlanRoom,
    );
    const { a, b } = walls[Math.floor((walls.length - 1) / 2)] as (typeof walls)[number];
    if (state === 'none') {
      for (const wall of walls) setEdge(wall.a, wall.b, NONE);
    } else {
      setEdge(a, b, { kind: secret ? 'secretDoor' : 'door', state });
    }
    doorCells.push(a, b);
    if (secret)
      hiddenDoors.push([a, b].map((cell) => cell.y * width + cell.x).sort((p, q) => p - q));
  }

  const areas: Zone[] = rooms.map((room, index) => ({
    id: newId(),
    kind: 'area',
    name: room.name,
    dc: null,
    skillId: null,
    cells: owner.flatMap((who, cell) => (who === index ? [cell] : [])),
  }));
  const furnishing = furnishRooms(
    // Stryker disable next-line ArrayDeclaration: equivalent, an entry that is no prop belongs to no room
    { rooms, doorCells, props: plan.props ?? [] },
    seedOf(plan.name),
    newId,
  );
  const doorZones = hiddenDoors.map(
    (cells, index): Zone => ({
      id: newId(),
      kind: 'secret',
      name: `${SECRET_DOOR_NAME} ${index + 1}`,
      dc: SECRET_DOOR_DC,
      skillId: null,
      cells,
    }),
  );
  const zones = [
    ...areas,
    ...doorZones,
    ...placeSecrets(
      { rooms, width, doorCells, props: furnishing.props, secrets: plan.secrets ?? [] },
      seedOf(`${plan.name}:secrets`),
      newId,
    ),
  ];
  const map: GridMap = {
    ...blank,
    ...(furnishing.props.length > 0 ? { props: furnishing.props } : {}),
    edges: { horizontal, vertical },
    terrain: owner.map((who): Terrain => {
      const material = materialAt(who);
      return who === NO_ROOM
        ? 'impassable'
        : material === null
          ? 'normal'
          : RULE_OF_MATERIAL[material];
    }),
    floor: owner.map((who): Material | null => materialAt(who)),
    zones,
    lights: lights.map((light) => lightOf(light, rooms, newId)),
    ambientLight: plan.ambientLight,
  };
  assertGridMap(map);
  return map;
}
