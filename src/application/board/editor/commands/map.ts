import {
  emptyEdges,
  horizontalIndex,
  NO_EDGE,
  verticalIndex,
} from '../../../../domain/board/edges';
import type {
  AmbientLight,
  Diagonal,
  Edge,
  GridMap,
  Material,
  Terrain,
} from '../../../../domain/board/GridMap';
import { propBox } from '../../../../domain/board/props';
import { accepted } from './accepted';
import { isSide } from './paint';

function keptCells<T extends { cells: readonly number[] }>(
  layers: readonly T[],
  from: GridMap,
  width: number,
  height: number,
): T[] {
  const kept: T[] = [];
  for (const item of layers) {
    const cells = item.cells
      .filter((cell) => cell % from.width < width && Math.floor(cell / from.width) < height)
      .map((cell) => Math.floor(cell / from.width) * width + (cell % from.width));
    if (cells.length > 0) kept.push({ ...item, cells });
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
  const floor = Array.from({ length: width * height }, (_, index): Material | null => {
    const x = index % width;
    const y = Math.floor(index / width);
    return x < map.width && y < map.height
      ? (map.floor[y * map.width + x] as Material | null)
      : null;
  });
  const diagonals = Array.from({ length: width * height }, (_, index): Diagonal => {
    const x = index % width;
    const y = Math.floor(index / width);
    return x < map.width && y < map.height
      ? (map.diagonals[y * map.width + x] as Diagonal)
      : 'none';
  });
  const tokens = map.tokens.filter(
    (token) => token.x + token.size <= width && token.y + token.size <= height,
  );
  const props = map.props?.filter((prop) => {
    const box = propBox(prop);
    return box !== null && box.x + box.width <= width && box.y + box.height <= height;
  });
  const tokenIds = new Set<string | null>(tokens.map((token) => token.id));
  const lights = map.lights
    .filter((light) => light.x < width && light.y < height)
    .map((light) => (tokenIds.has(light.tokenId) ? light : { ...light, tokenId: null }));

  return {
    ...map,
    width,
    height,
    edges: { horizontal, vertical },
    terrain,
    diagonals,
    ...(props && { props }),
    floor,
    zones: keptCells(map.zones, map, width, height),
    ambience: keptCells(map.ambience, map, width, height),
    lights,
    tokens,
  };
}

export const setAmbientLight = (map: GridMap, ambientLight: AmbientLight): GridMap => ({
  ...map,
  ambientLight,
});

export const toggleFog = (map: GridMap): GridMap => ({ ...map, fog: !map.fog });

/** The map showing or hiding its own grid on the table; the same map when it already does. */
export const setGridShown = (map: GridMap, gridShown: boolean): GridMap =>
  map.gridShown === gridShown ? map : { ...map, gridShown };

/** The map showing or hiding its own walls on the table; the same map when it already does. */
export const setWallsShown = (map: GridMap, wallsShown: boolean): GridMap =>
  map.wallsShown === wallsShown ? map : { ...map, wallsShown };

/**
 * The map as the editor draws it: with its grid and walls, which placing walls needs, unless the game
 * master previews the table, which draws them as the table will.
 */
export const asDrawnInEditor = (map: GridMap, preview: boolean): GridMap =>
  preview || (map.gridShown && map.wallsShown)
    ? map
    : { ...map, gridShown: true, wallsShown: true };

const sameGrid = (a: GridMap['grid'], b: GridMap['grid']): boolean =>
  a.cellPx === b.cellPx && a.offsetX === b.offsetX && a.offsetY === b.offsetY;

/** The picture under the grid, with the grid placed on it; the same map when the id is not a stored file's or the grid is not valid. */
export function setBackground(map: GridMap, assetId: string, grid: GridMap['grid']): GridMap {
  const current = map.background;
  if (current?.assetId === assetId && sameGrid(map.grid, grid)) return map;
  return accepted({ ...map, background: { assetId }, grid }, map);
}

/** The map with no picture under the grid; the grid stays as it is. */
export const clearBackground = (map: GridMap): GridMap =>
  map.background === null ? map : { ...map, background: null };

/** Places the grid on the picture; the same map when it is already there or the grid is not valid. */
export function setGrid(map: GridMap, grid: GridMap['grid']): GridMap {
  if (sameGrid(map.grid, grid)) return map;
  return accepted({ ...map, grid }, map);
}
