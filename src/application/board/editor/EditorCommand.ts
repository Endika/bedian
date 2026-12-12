import {
  type EdgeAddress,
  emptyEdges,
  horizontalIndex,
  NO_EDGE,
  verticalIndex,
} from '../../../domain/board/edges';
import {
  type Edge,
  type GridMap,
  MAX_SIDE,
  MIN_SIDE,
  type Terrain,
  type Zone,
} from '../../../domain/board/GridMap';

export type Brush = 1 | 3;

const stateOf = (edge: Edge): string | null => ('state' in edge ? edge.state : null);

export const sameEdge = (a: Edge, b: Edge): boolean =>
  a.kind === b.kind && stateOf(a) === stateOf(b);

const isSide = (value: number): boolean =>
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

function keptZones(zones: readonly Zone[], from: GridMap, width: number, height: number): Zone[] {
  const kept: Zone[] = [];
  for (const zone of zones) {
    const cells = zone.cells
      .filter((cell) => cell % from.width < width && Math.floor(cell / from.width) < height)
      .map((cell) => Math.floor(cell / from.width) * width + (cell % from.width));
    if (cells.length > 0) kept.push({ ...zone, cells });
  }
  return kept;
}

/**
 * The map at a new size. Everything that still fits stays where it is (the new border edges are the
 * ones that were already at those lines); what falls outside is dropped, and a light whose token
 * was dropped stays as a fixed light. The same map when the size is the same or out of range.
 */
export function resizeMap(map: GridMap, width: number, height: number): GridMap {
  if (!isSide(width) || !isSide(height)) return map;
  if (width === map.width && height === map.height) return map;

  const blank = emptyEdges(width, height);
  const horizontal = blank.horizontal.map((_, index) => {
    const x = index % width;
    const y = Math.floor(index / width);
    return x < map.width && y <= map.height
      ? (map.edges.horizontal[horizontalIndex(map.width, x, y)] as Edge)
      : NO_EDGE;
  });
  const vertical = blank.vertical.map((_, index) => {
    const x = index % (width + 1);
    const y = Math.floor(index / (width + 1));
    return x <= map.width && y < map.height
      ? (map.edges.vertical[verticalIndex(map.width, x, y)] as Edge)
      : NO_EDGE;
  });
  const terrain = Array.from({ length: width * height }, (_, index): Terrain => {
    const x = index % width;
    const y = Math.floor(index / width);
    return x < map.width && y < map.height ? (map.terrain[y * map.width + x] as Terrain) : 'normal';
  });
  const tokens = map.tokens.filter(
    (token) => token.x + token.size <= width && token.y + token.size <= height,
  );
  const tokenIds = new Set(tokens.map((token) => token.id));
  const lights = map.lights
    .filter((light) => light.x < width && light.y < height)
    .map((light) =>
      light.tokenId === null || tokenIds.has(light.tokenId) ? light : { ...light, tokenId: null },
    );

  return {
    ...map,
    width,
    height,
    edges: { horizontal, vertical },
    terrain,
    zones: keptZones(map.zones, map, width, height),
    lights,
    tokens,
  };
}

export const toggleFog = (map: GridMap): GridMap => ({ ...map, fog: !map.fog });
