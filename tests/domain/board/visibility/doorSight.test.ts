import { describe, expect, it } from 'vitest';
import type { Cell } from '../../../../src/domain/board/edges';
import type { Edge, GridMap } from '../../../../src/domain/board/GridMap';
import { computeVisibility } from '../../../../src/domain/board/visibility/computeVisibility';
import { srdVision } from '../../../../src/domain/mechanics/srd/srdVision';
import { openMap, withEdge } from '../moveFixtures';
import { blockingEdgesOnLine } from './references';

const OPEN_DOOR: Edge = { kind: 'door', state: 'open' };
const WALL: Edge = { kind: 'wall' };

/** A hall of 21 by 20 cells with a wall between rows 9 and 10 over the given columns, with an open door in place of the wall at the columns in `gaps`. */
function hall(gaps: readonly number[], wallColumns: readonly number[]): GridMap {
  let map: GridMap = {
    ...openMap(21, 20, [
      {
        id: 'V',
        x: 0,
        y: 0,
        size: 1,
        category: 'medium',
        label: 'V',
        kind: 'player',
        side: 'party',
        hidden: false,
        monsterId: null,
        ownerId: null,
      },
    ]),
  };
  for (const x of wallColumns) {
    map = withEdge(map, { x, y: 9 }, { x, y: 10 }, gaps.includes(x) ? OPEN_DOOR : WALL);
  }
  return map;
}

const COLUMNS = Array.from({ length: 21 }, (_, x) => x);

/**
 * How many cells south of the wall the viewer sees, and how many an exact line to each centre would
 * show; the first are always among the second.
 */
function below(map: GridMap, viewer: Cell): { seen: number; exact: number } {
  const placed = { ...map, tokens: map.tokens.map((token) => ({ ...token, ...viewer })) };
  const result = computeVisibility(placed, [{ tokenId: 'V' }], [], srdVision);
  let seen = 0;
  let exact = 0;
  for (let y = 10; y < 20; y++) {
    for (let x = 0; x < 21; x++) {
      const clear = blockingEdgesOnLine(placed, viewer, { x, y }) === 0;
      const sees = result.inSight[y * 21 + x] === true;
      expect(sees && !clear, `(${x}, ${y}) is seen through a wall`).toBe(false);
      if (sees) seen++;
      if (clear) exact++;
    }
  }
  return { seen, exact };
}

describe('looking through a door in a wall, south of it', () => {
  const oneCell = hall([10], COLUMNS);
  const twoCells = hall([10, 11], COLUMNS);
  const endOfWall = hall(
    [],
    COLUMNS.filter((x) => x <= 10),
  );

  it.each([
    ['in front of a door of one cell', oneCell, { x: 10, y: 9 }, 84, 100],
    ['diagonally next to it', oneCell, { x: 11, y: 9 }, 23, 37],
    ['2 away and 3 aside', oneCell, { x: 13, y: 8 }, 7, 13],
    ['3 away and 4 aside', oneCell, { x: 14, y: 7 }, 10, 14],
    ['diagonally next to a door of two cells', twoCells, { x: 12, y: 9 }, 42, 54],
    ['in front of a door of two cells', twoCells, { x: 10, y: 9 }, 129, 140],
    ['peeking past the end of a wall', endOfWall, { x: 11, y: 9 }, 137, 145],
    ['standing clear of the end of a wall', endOfWall, { x: 12, y: 8 }, 145, 145],
  ] satisfies [string, GridMap, Cell, number, number][])(
    'sees %s: %i cells of the %i that an exact line shows',
    (_name, map, viewer, seen, exact) => {
      expect(below(map, viewer)).toEqual({ seen, exact });
    },
  );
});
