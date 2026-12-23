import type { DiagonalCell } from '../../../../domain/board/edgeShapes';
import { type EdgeAddress, NO_EDGE, sameEdge } from '../../../../domain/board/edges';
import {
  type Diagonal,
  type Edge,
  type GridMap,
  MAX_SIDE,
  MIN_SIDE,
  type Terrain,
} from '../../../../domain/board/GridMap';

export type Brush = 1 | 3;

export const isSide = (value: number): boolean =>
  Number.isInteger(value) && value >= MIN_SIDE && value <= MAX_SIDE;

/** The map with `edge` on the border at `address`; the same map when the address is outside it or the edge is already there. */
export function paintEdge(map: GridMap, address: EdgeAddress, edge: Edge): GridMap {
  const current = map.edges[address.axis];
  const { index } = address;
  if (!Number.isInteger(index) || index < 0 || index >= current.length) return map;
  if (sameEdge(current[index] as Edge, edge)) return map;
  const next = current.slice();
  next[index] = edge;
  return { ...map, edges: { ...map.edges, [address.axis]: next } };
}

/** The map with `edge` on every border of `addresses`, which lie inside it; the same map when none of them changes. */
export function paintEdges(map: GridMap, addresses: readonly EdgeAddress[], edge: Edge): GridMap {
  const next = { horizontal: map.edges.horizontal.slice(), vertical: map.edges.vertical.slice() };
  let changed = false;
  for (const { axis, index } of addresses) {
    if (!sameEdge(next[axis][index] as Edge, edge)) {
      next[axis][index] = edge;
      changed = true;
    }
  }
  return changed ? { ...map, edges: next } : map;
}

export const eraseEdge = (map: GridMap, address: EdgeAddress): GridMap =>
  paintEdge(map, address, NO_EDGE);

/**
 * Paints the square of `brush` by `brush` cells centred on `cell`, cut at the borders of the map.
 * The same map when the centre is outside it or nothing would change.
 */
export function paintTerrain(
  map: GridMap,
  cell: { x: number; y: number },
  terrain: Terrain,
  brush: Brush,
): GridMap {
  const { width, height } = map;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height;
  if (!Number.isInteger(cell.x) || !Number.isInteger(cell.y) || !inside(cell.x, cell.y)) return map;
  const reach = (brush - 1) / 2;
  const next = map.terrain.slice();
  let changed = false;
  for (let y = cell.y - reach; y <= cell.y + reach; y++) {
    for (let x = cell.x - reach; x <= cell.x + reach; x++) {
      if (inside(x, y) && next[y * width + x] !== terrain) {
        next[y * width + x] = terrain;
        changed = true;
      }
    }
  }
  return changed ? { ...map, terrain: next } : map;
}

/** The map with `terrain` on the cells at `cells` (indices inside the map); the same map when none of them changes. */
export function paintTerrainCells(
  map: GridMap,
  cells: readonly number[],
  terrain: Terrain,
): GridMap {
  const next = map.terrain.slice();
  let changed = false;
  for (const cell of cells) {
    if (next[cell] !== terrain) {
      next[cell] = terrain;
      changed = true;
    }
  }
  return changed ? { ...map, terrain: next } : map;
}

/** The map with `diagonal` on the cells at `cells` (indices inside the map); the same map when none of them changes. */
export function paintDiagonalCells(
  map: GridMap,
  cells: readonly number[],
  diagonal: Diagonal,
): GridMap {
  const next = map.diagonals.slice();
  let changed = false;
  for (const cell of cells) {
    if (next[cell] !== diagonal) {
      next[cell] = diagonal;
      changed = true;
    }
  }
  return changed ? { ...map, diagonals: next } : map;
}

/**
 * The map with `edge` on every border of `edges` and the diagonal walls of `diagonals`, in one step so
 * that a shape is a single undo; the same map when none of them changes.
 */
export function paintShape(
  map: GridMap,
  edges: readonly EdgeAddress[],
  edge: Edge,
  diagonals: readonly DiagonalCell[],
): GridMap {
  const cellsOf = (kind: DiagonalCell['diagonal']) =>
    diagonals.filter(({ diagonal }) => diagonal === kind).map(({ cell }) => cell);
  const walled = paintDiagonalCells(
    paintEdges(map, edges, edge),
    cellsOf('backslash'),
    'backslash',
  );
  return paintDiagonalCells(walled, cellsOf('slash'), 'slash');
}
