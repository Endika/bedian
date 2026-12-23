import { describe, expect, test } from 'vitest';
import { doorAtPoint } from '../../../../src/application/board/table/doorAtPoint';
import { horizontalIndex, verticalIndex } from '../../../../src/domain/board/edges';
import { openMap, withEdge } from '../../../domain/board/moveFixtures';

const door = { kind: 'door', state: 'closed' } as const;
const CELL = 40;

describe('the door under a touch', () => {
  test('a touch on a horizontal door, along its length', () => {
    const map = withEdge(openMap(6, 6), { x: 2, y: 1 }, { x: 2, y: 2 }, door);
    const index = horizontalIndex(6, 2, 2);
    expect(doorAtPoint(map, { x: 2.5 * CELL, y: 2 * CELL }, CELL)).toStrictEqual({
      edge: { axis: 'horizontal', index: index },
      state: 'closed',
      secret: false,
    });
    expect(doorAtPoint(map, { x: 2.5 * CELL, y: 2.2 * CELL }, CELL)).toStrictEqual({
      edge: { axis: 'horizontal', index: index },
      state: 'closed',
      secret: false,
    });
    expect(doorAtPoint(map, { x: 2.5 * CELL, y: 1.8 * CELL }, CELL)).toStrictEqual({
      edge: { axis: 'horizontal', index: index },
      state: 'closed',
      secret: false,
    });
  });

  test('walls and secret doors are not touched', () => {
    let map = withEdge(openMap(6, 6), { x: 2, y: 1 }, { x: 2, y: 2 }, { kind: 'wall' });
    map = withEdge(map, { x: 1, y: 3 }, { x: 2, y: 3 }, { kind: 'secretDoor', state: 'closed' });
    expect(doorAtPoint(map, { x: 2.5 * CELL, y: 2 * CELL }, CELL)).toBeNull();
    expect(doorAtPoint(map, { x: 2 * CELL, y: 3.5 * CELL }, CELL)).toBeNull();
  });

  test('two doors meeting at a corner: the nearer wins, and on a tie the later edge', () => {
    let map = withEdge(openMap(6, 6), { x: 2, y: 1 }, { x: 2, y: 2 }, door);
    map = withEdge(map, { x: 2, y: 2 }, { x: 3, y: 2 }, door);
    const across = {
      edge: { axis: 'horizontal', index: horizontalIndex(6, 2, 2) },
      state: 'closed',
      secret: false,
    };
    const along = {
      edge: { axis: 'vertical', index: verticalIndex(6, 3, 2) },
      state: 'closed',
      secret: false,
    };
    expect(doorAtPoint(map, { x: 2.85 * CELL, y: 2.05 * CELL }, CELL)).toStrictEqual(across);
    expect(doorAtPoint(map, { x: 2.95 * CELL, y: 2.25 * CELL }, CELL)).toStrictEqual(along);
    expect(doorAtPoint(map, { x: 2.75 * CELL, y: 2.25 * CELL }, CELL)).toStrictEqual(along);
  });
});

describe('a secret door under a touch', () => {
  const secret = { kind: 'secretDoor', state: 'locked' } as const;
  const map = withEdge(openMap(6, 6), { x: 2, y: 1 }, { x: 2, y: 2 }, secret);
  const at = { x: 2.5 * CELL, y: 2 * CELL };

  test('is found only for whoever may see it, and says it is secret', () => {
    expect(doorAtPoint(map, at, CELL, true)).toStrictEqual({
      edge: { axis: 'horizontal', index: horizontalIndex(6, 2, 2) },
      state: 'locked',
      secret: true,
    });
    expect(doorAtPoint(map, at, CELL, false)).toBeNull();
    expect(doorAtPoint(map, at, CELL)).toBeNull();
  });

  test('a wall is no door even then', () => {
    const wall = withEdge(openMap(6, 6), { x: 2, y: 1 }, { x: 2, y: 2 }, { kind: 'wall' });
    expect(doorAtPoint(wall, at, CELL, true)).toBeNull();
  });
});
