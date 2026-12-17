import type { Cell } from '../../../src/domain/board/edges';
import { emptyEdges, horizontalIndex, verticalIndex } from '../../../src/domain/board/edges';
import type {
  Diagonal,
  Edge,
  GridMap,
  MapToken,
  SizeCategory,
  Terrain,
} from '../../../src/domain/board/GridMap';
import type { MoveContext } from '../../../src/domain/board/moveStep';
import type { Allegiance } from '../../../src/domain/mechanics/MovementPolicy';

const CATEGORY_OF_SIZE: readonly SizeCategory[] = [
  'medium',
  'medium',
  'large',
  'huge',
  'gargantuan',
];

export const mover = (
  x: number,
  y: number,
  size = 1,
  category: SizeCategory = CATEGORY_OF_SIZE[size] as SizeCategory,
): MapToken => ({
  id: 'me',
  x,
  y,
  size,
  category,
  label: 'Aldara',
  kind: 'player',
  side: 'party',
  hidden: false,
  monsterId: null,
  ownerId: 'u1',
});

export const pawn = (
  id: string,
  x: number,
  y: number,
  size = 1,
  category: SizeCategory = CATEGORY_OF_SIZE[size] as SizeCategory,
): MapToken => ({
  id,
  x,
  y,
  size,
  category,
  label: id,
  kind: 'monster',
  side: 'foe',
  hidden: false,
  monsterId: null,
  ownerId: null,
});

/** A map of normal terrain with no edges, holding the given tokens. */
export function openMap(width: number, height: number, tokens: readonly MapToken[] = []): GridMap {
  return {
    width,
    height,
    cellFeet: 5,
    grid: { cellPx: 70, offsetX: 0, offsetY: 0 },
    gridShown: true,
    wallsShown: true,
    edges: emptyEdges(width, height),
    terrain: Array.from({ length: width * height }, (): Terrain => 'normal'),
    diagonals: Array.from({ length: width * height }, (): Diagonal => 'none'),
    floor: Array.from({ length: width * height }, () => null),
    zones: [],
    lights: [],
    tokens,
    ambience: [],
    ambientLight: 'dark',
    background: null,
    fog: true,
  };
}

/** The same map with `edge` on the side that the two adjacent cells share. */
export function withEdge(map: GridMap, a: Cell, b: Cell, edge: Edge): GridMap {
  const horizontal = [...map.edges.horizontal];
  const vertical = [...map.edges.vertical];
  if (a.y === b.y) {
    vertical[verticalIndex(map.width, Math.max(a.x, b.x), a.y)] = edge;
  } else {
    horizontal[horizontalIndex(map.width, a.x, Math.max(a.y, b.y))] = edge;
  }
  return { ...map, edges: { horizontal, vertical } };
}

export const withWall = (map: GridMap, a: Cell, b: Cell): GridMap =>
  withEdge(map, a, b, { kind: 'wall' });

export function withTerrain(map: GridMap, at: Cell, terrain: Terrain): GridMap {
  const cells = [...map.terrain];
  cells[at.y * map.width + at.x] = terrain;
  return { ...map, terrain: cells };
}

export function withDiagonal(map: GridMap, at: Cell, diagonal: Diagonal): GridMap {
  const cells = [...map.diagonals];
  cells[at.y * map.width + at.x] = diagonal;
  return { ...map, diagonals: cells };
}

export const context = (overrides: Partial<MoveContext> = {}): MoveContext => ({
  remainingFeet: 30,
  allegiance: 'party',
  occupants: new Map<string, Allegiance>(),
  ...overrides,
});
