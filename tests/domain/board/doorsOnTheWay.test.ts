import { describe, expect, test } from 'vitest';
import { toMapToken } from '../../../src/domain/board/BoardToken';
import { asIfOpened, doorAtHand, doorsOnTheWay } from '../../../src/domain/board/doorsOnTheWay';
import type { Cell } from '../../../src/domain/board/edges';
import { horizontalIndex, verticalIndex } from '../../../src/domain/board/edges';
import type { DoorState, GridMap, MapToken } from '../../../src/domain/board/GridMap';
import { boardToken } from '../../server/board/boardFixtures';
import { openMap, withEdge } from './moveFixtures';

const door = (map: GridMap, a: Cell, b: Cell, state: DoorState): GridMap =>
  withEdge(map, a, b, { kind: 'door', state });
const vertical = (x: number, y: number) => ({ axis: 'vertical', index: verticalIndex(5, x, y) });
const horizontal = (x: number, y: number) => ({
  axis: 'horizontal',
  index: horizontalIndex(5, x, y),
});
const at = (x: number, y: number, size: 1 | 2 = 1): MapToken =>
  toMapToken(boardToken({ x, y, size }));

/** Shut doors on the four sides of the cell (2, 2), the lower one locked, and an open and a secret one farther on. */
const ringed = () => {
  let map = door(openMap(5, 5), { x: 1, y: 2 }, { x: 2, y: 2 }, 'closed');
  map = door(map, { x: 2, y: 2 }, { x: 3, y: 2 }, 'closed');
  map = door(map, { x: 2, y: 1 }, { x: 2, y: 2 }, 'closed');
  map = door(map, { x: 2, y: 2 }, { x: 2, y: 3 }, 'locked');
  map = door(map, { x: 3, y: 2 }, { x: 4, y: 2 }, 'open');
  return withEdge(map, { x: 0, y: 2 }, { x: 1, y: 2 }, { kind: 'secretDoor', state: 'closed' });
};

describe('the doors on the way', () => {
  test.each([
    ['in by the left', at(1, 2), [{ x: 2, y: 2 }], [vertical(2, 2)]],
    [
      'out by the right, and through an open one',
      at(2, 2),
      [
        { x: 3, y: 2 },
        { x: 4, y: 2 },
      ],
      [vertical(3, 2)],
    ],
    ['down from above', at(2, 1), [{ x: 2, y: 2 }], [horizontal(2, 2)]],
    ['up from below', at(2, 3), [{ x: 2, y: 2 }], [horizontal(2, 3)]],
    [
      'straight across',
      at(1, 2),
      [
        { x: 2, y: 2 },
        { x: 3, y: 2 },
      ],
      [vertical(2, 2), vertical(3, 2)],
    ],
    ['a corner', at(1, 1), [{ x: 2, y: 2 }], [horizontal(2, 2), vertical(2, 2)]],
    [
      'past them',
      at(1, 1),
      [
        { x: 1, y: 2 },
        { x: 1, y: 3 },
      ],
      [],
    ],
    [
      'round them',
      at(1, 2),
      [
        { x: 1, y: 1 },
        { x: 2, y: 1 },
        { x: 3, y: 1 },
      ],
      [],
    ],
    ['through a secret one', at(0, 2), [{ x: 1, y: 2 }], []],
    ['nowhere', at(2, 2), [], []],
  ])('are those of the edges it crosses, %s', (_, token, path, edges) => {
    expect(doorsOnTheWay(ringed(), token, path).map(({ edge }) => edge)).toStrictEqual(edges);
  });

  test('of a big creature are all that it sweeps', () => {
    expect(doorsOnTheWay(ringed(), at(0, 1, 2), [{ x: 1, y: 1 }])).toStrictEqual([
      { edge: horizontal(2, 2), state: 'closed' },
      { edge: vertical(2, 2), state: 'closed' },
    ]);
  });

  test('say how they are shut', () => {
    expect(doorsOnTheWay(ringed(), at(2, 2), [{ x: 2, y: 3 }])).toStrictEqual([
      { edge: horizontal(2, 3), state: 'locked' },
    ]);
  });
});

test('a map as if opened has its closed doors open, and the locked ones only when asked', () => {
  const doors = (map: GridMap) =>
    [...map.edges.horizontal, ...map.edges.vertical].flatMap((edge) =>
      'state' in edge ? [`${edge.kind} ${edge.state}`] : [],
    );
  const kept = ['secretDoor closed', 'door open', 'door open', 'door open'];
  expect(doors(asIfOpened(ringed(), false))).toStrictEqual(['door open', 'door locked', ...kept]);
  expect(doors(asIfOpened(ringed(), true))).toStrictEqual(['door open', 'door open', ...kept]);
});

describe('the door at hand', () => {
  test.each([
    ['the cell beyond it', { x: 1, y: 2 }, { edge: vertical(2, 2), state: 'closed' }],
    ['one locked', { x: 2, y: 3 }, { edge: horizontal(2, 3), state: 'locked' }],
    ['its own cell, with several around', { x: 2, y: 2 }, null],
    ['a cell with no door', { x: 1, y: 1 }, null],
  ])('of whoever touches %s', (_, cell, door) => {
    expect(doorAtHand(ringed(), at(2, 2), cell)).toStrictEqual(door);
  });

  test('is the only one there is in its own cell, and none from farther away', () => {
    const map = door(openMap(5, 5), { x: 1, y: 2 }, { x: 2, y: 2 }, 'closed');
    const found = { edge: vertical(2, 2), state: 'closed' };
    expect(doorAtHand(map, at(1, 2), { x: 1, y: 2 })).toStrictEqual(found);
    expect(doorAtHand(map, at(0, 2), { x: 1, y: 2 })).toBeNull();
    expect(doorAtHand(map, at(1, 2), { x: 1, y: 1 })).toBeNull();
  });
});
