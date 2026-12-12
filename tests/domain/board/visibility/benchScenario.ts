import { emptyEdges, horizontalIndex, verticalIndex } from '../../../../src/domain/board/edges';
import type { Edge, GridMap, Light, MapToken } from '../../../../src/domain/board/GridMap';
import type { Viewer } from '../../../../src/domain/board/visibility/computeVisibility';
import { openMap } from '../moveFixtures';

const WALL: Edge = { kind: 'wall' };
const DOOR: Edge = { kind: 'door', state: 'closed' };

const token = (id: string, x: number, y: number): MapToken => ({
  id,
  x,
  y,
  size: 1,
  category: 'medium',
  label: id,
  kind: 'player',
  side: 'party',
  hidden: false,
  monsterId: null,
  ownerId: null,
});

/**
 * A dungeon of 40 by 30 cells: a grid of rooms of 10 by 10 whose walls have a closed door every
 * so often, four viewers and four lights (two of them carried), the load the tablet has to bear.
 */
export type Scenario = { map: GridMap; viewers: Viewer[]; lights: Light[] };

export function benchScenario(): Scenario {
  const width = 40;
  const height = 30;
  const { horizontal, vertical } = emptyEdges(width, height);
  const edges = { horizontal: [...horizontal], vertical: [...vertical] };
  for (let y = 0; y < height; y++) {
    for (const x of [10, 20, 30]) {
      edges.vertical[verticalIndex(width, x, y)] = y % 10 === 4 ? DOOR : WALL;
    }
  }
  for (let x = 0; x < width; x++) {
    for (const y of [10, 20]) {
      edges.horizontal[horizontalIndex(width, x, y)] = x % 10 === 6 ? DOOR : WALL;
    }
  }
  for (let x = 0; x < width; x += 3) {
    for (let y = 2; y < height; y += 7) {
      edges.vertical[verticalIndex(width, x, y)] = WALL;
    }
  }
  const tokens = [token('a', 2, 2), token('b', 14, 4), token('c', 25, 15), token('d', 35, 25)];
  const light = (x: number, y: number, tokenId: string | null): Light => ({
    id: `light-${x}-${y}-${tokenId}`,
    x,
    y,
    brightFeet: 20,
    dimFeet: 20,
    color: '#ffcc66',
    flicker: 'torch',
    tokenId,
  });
  return {
    map: { ...openMap(width, height, tokens), edges },
    viewers: tokens.map((t) => ({ tokenId: t.id, senses: { darkvisionFeet: 60 } })),
    lights: [light(5, 5, null), light(18, 12, null), light(0, 0, 'c'), light(0, 0, 'd')],
  };
}

/** The biggest map, 60 by 60 and open, with ten lights (two of them carried) and six viewers: the worst case for the sweeps. */
export function bigScenario(): Scenario {
  const tokens = Array.from({ length: 6 }, (_, n) => token(`v${n}`, 5 + 9 * n, 10 + 7 * (n % 3)));
  const light = (n: number): Light => ({
    id: `light-${n}`,
    x: 4 + 6 * n,
    y: 6 + 5 * n,
    brightFeet: 20,
    dimFeet: 20,
    color: '#ffcc66',
    flicker: 'torch',
    tokenId: n < 2 ? `v${n}` : null,
  });
  return {
    map: openMap(60, 60, tokens),
    viewers: tokens.map((t) => ({ tokenId: t.id, senses: { darkvisionFeet: 60 } })),
    lights: Array.from({ length: 10 }, (_, n) => light(n)),
  };
}
