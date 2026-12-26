// Generated from src/domain/board/openGround.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { horizontalIndex, verticalIndex } from './edges.ts';
import type { Edge, GridMap, Terrain } from './GridMap.ts';
import { propCellsWhere } from './props.ts';

/** Water is swum, not stood on. */
const STANDABLE: ReadonlySet<Terrain> = new Set(['normal', 'difficult']);

/**
 * False on impassable or watery ground, a diagonal wall, an uncrossable prop or a wall inside the
 * square. The square must lie on the map.
 */
export type OpenGround = (size: number, x: number, y: number) => boolean;

export function openGroundOf(
  map: Pick<GridMap, 'width' | 'terrain' | 'diagonals' | 'edges' | 'props'>,
): OpenGround {
  const solid = propCellsWhere(map, 'blocksMove');
  return (size, x, y) => {
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        const at = (y + dy) * map.width + x + dx;
        if (
          !STANDABLE.has(map.terrain[at] as Terrain) ||
          map.diagonals[at] !== 'none' ||
          solid.has(at)
        ) {
          return false;
        }
        const insideRight = dx < size - 1;
        const insideBelow = dy < size - 1;
        const right = map.edges.vertical[verticalIndex(map.width, x + dx + 1, y + dy)] as Edge;
        const below = map.edges.horizontal[horizontalIndex(map.width, x + dx, y + dy + 1)] as Edge;
        if ((insideRight && right.kind !== 'none') || (insideBelow && below.kind !== 'none')) {
          return false;
        }
      }
    }
    return true;
  };
}
