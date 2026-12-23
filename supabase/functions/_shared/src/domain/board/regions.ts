// Generated from src/domain/board/regions.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { horizontalIndex, verticalIndex } from './edges.ts';
import type { Edge, GridMap } from './GridMap.ts';
import { blocks } from './moveStep.ts';
import type { OpenGround } from './openGround.ts';

const NO_REGION = -1;

/**
 * The walkable regions of the map, each as the cells it holds (indices `y * width + x`): the cells a
 * creature can stand on that reach each other by steps along the four sides that no wall, window, secret
 * door or shut door stops. The regions come in the order of their first cell, row by row.
 */
export function regionsOf(map: GridMap, ground: OpenGround): number[][] {
  const { width } = map;
  const labels = new Int32Array(width * map.height).fill(NO_REGION);
  const regions: number[][] = [];
  const open = (edge: Edge | undefined): boolean => !blocks(edge as Edge);
  for (const start of labels.keys()) {
    if (labels[start] !== NO_REGION || !ground(1, start % width, Math.floor(start / width))) {
      continue;
    }
    const cells = [start];
    labels[start] = regions.length;
    for (const cell of cells) {
      const x = cell % width;
      const y = Math.floor(cell / width);
      // Above or below the map there is no cell to label; at the sides the row would wrap to the next or the last one.
      const around: [number, number, Edge | undefined][] = [
        [x + 1, y, x + 1 < width ? map.edges.vertical[verticalIndex(width, x + 1, y)] : undefined],
        [x - 1, y, x > 0 ? map.edges.vertical[verticalIndex(width, x, y)] : undefined],
        [x, y + 1, map.edges.horizontal[horizontalIndex(width, x, y + 1)]],
        [x, y - 1, map.edges.horizontal[horizontalIndex(width, x, y)]],
      ];
      for (const [nx, ny, edge] of around) {
        const index = ny * width + nx;
        if (edge !== undefined && open(edge) && labels[index] === NO_REGION && ground(1, nx, ny)) {
          labels[index] = regions.length;
          cells.push(index);
        }
      }
    }
    regions.push(cells);
  }
  return regions;
}
