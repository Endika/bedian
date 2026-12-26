import { withEdgeAt } from '../../domain/board/doors';
import {
  type Cell,
  type EdgeAddress,
  edgeBetween,
  horizontalIndex,
  verticalIndex,
} from '../../domain/board/edges';
import type {
  AmbienceLayer,
  DoorState,
  GridMap,
  Light,
  MapToken,
  Material,
  PlacedProp,
} from '../../domain/board/GridMap';
import { blankMap } from '../board/editor/blankMap';

type Area = { x: number; y: number; width: number; height: number };
type Room = Area & { material: Material };
type Mood = Area & Pick<AmbienceLayer, 'kind' | 'intensity'>;

export type Doorway = readonly [Cell, Cell];

export type StagePlan = {
  width: number;
  height: number;
  rooms: readonly Room[];
  ambience: readonly Mood[];
  /** Each between adjacent cells. */
  doors: readonly Doorway[];
  props: readonly Omit<PlacedProp, 'id'>[];
  lights: readonly Omit<Light, 'id' | 'tokenId'>[];
  tokens: readonly MapToken[];
};

function wallsOf(mapWidth: number, { x, y, width, height }: Area): readonly EdgeAddress[] {
  const columns = Array.from({ length: width }, (_, step) => x + step);
  const rows = Array.from({ length: height }, (_, step) => y + step);
  return [
    ...[y, y + height].flatMap((row) =>
      columns.map((column) => ({
        axis: 'horizontal' as const,
        index: horizontalIndex(mapWidth, column, row),
      })),
    ),
    ...[x, x + width].flatMap((column) =>
      rows.map((row) => ({
        axis: 'vertical' as const,
        index: verticalIndex(mapWidth, column, row),
      })),
    ),
  ];
}

/** The cells must be adjacent. */
export function withDoor(map: GridMap, [a, b]: Doorway, state: DoorState): GridMap {
  const address = edgeBetween(map.width, map.height, a, b);
  if (address === null) throw new Error('A door goes between two cells that are side by side');
  return withEdgeAt(map, address, { kind: 'door', state });
}

const within = ({ x, y, width, height }: Area, cell: Cell): boolean =>
  cell.x >= x && cell.x < x + width && cell.y >= y && cell.y < y + height;

export function stageOf(plan: StagePlan): GridMap {
  const { width, height, rooms, ambience, doors, props, lights, tokens } = plan;
  const blank = blankMap(width, height);
  const walled = rooms
    .flatMap((room) => wallsOf(width, room))
    .reduce((map, wall) => withEdgeAt(map, wall, { kind: 'wall' }), blank);
  const cells = blank.floor.map((_, index) => ({ x: index % width, y: Math.floor(index / width) }));
  return {
    ...doors.reduce((map, door) => withDoor(map, door, 'closed'), walled),
    floor: cells.map((cell) => rooms.find((one) => within(one, cell))?.material ?? null),
    ambience: ambience.map(({ kind, intensity, ...area }, index) => ({
      id: `mood-${index}`,
      kind,
      intensity,
      cells: cells.flatMap((cell, at) => (within(area, cell) ? [at] : [])),
    })),
    props: props.map((prop, index) => ({ ...prop, id: `prop-${index}` })),
    lights: lights.map((light, index) => ({ ...light, id: `light-${index}`, tokenId: null })),
    tokens,
  };
}
