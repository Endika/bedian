// Generated from src/domain/board/regions.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { horizontalIndex, verticalIndex } from './edges.ts';
import type { Edge, GridMap } from './GridMap.ts';
import { blocks } from './moveStep.ts';
import type { OpenGround } from './openGround.ts';

/** The cells next to one, by an orthogonal step with no wall, window, secret door or shut door. */
function stepsOn(map: GridMap, ground: OpenGround): (cell: number) => number[] {
  const { width } = map;
  const open = (edge: Edge | undefined): boolean => edge !== undefined && !blocks(edge);
  return (cell) => {
    const x = cell % width;
    const y = Math.floor(cell / width);
    // Above or below the map there is no cell to step on; at the sides the row would wrap to the
    // next or the last one.
    const around: [number, number, Edge | undefined][] = [
      [x, y - 1, map.edges.horizontal[horizontalIndex(width, x, y)]],
      [x - 1, y, x > 0 ? map.edges.vertical[verticalIndex(width, x, y)] : undefined],
      [x + 1, y, x + 1 < width ? map.edges.vertical[verticalIndex(width, x + 1, y)] : undefined],
      [x, y + 1, map.edges.horizontal[horizontalIndex(width, x, y + 1)]],
    ];
    return around
      .filter(([nx, ny, edge]) => open(edge) && ground(1, nx, ny))
      .map(([nx, ny]) => ny * width + nx);
  };
}

/** What can be reached from a cell, itself first and then from the fewest steps to the most. */
export function reachedFrom(map: GridMap, ground: OpenGround, start: number): number[] {
  const steps = stepsOn(map, ground);
  const reached = new Set([start]);
  for (const cell of reached) for (const next of steps(cell)) reached.add(next);
  return [...reached];
}

/**
 * Cells (indices `y * width + x`) that reach each other by orthogonal steps with no wall, window,
 * secret door or shut door. Regions are ordered by their first cell, row by row.
 */
export function regionsOf(map: GridMap, ground: OpenGround): number[][] {
  const seen = new Set<number>();
  const regions: number[][] = [];
  for (let start = 0; start < map.width * map.height; start += 1) {
    if (seen.has(start) || !ground(1, start % map.width, Math.floor(start / map.width))) continue;
    const cells = reachedFrom(map, ground, start);
    for (const cell of cells) seen.add(cell);
    regions.push(cells);
  }
  return regions;
}
