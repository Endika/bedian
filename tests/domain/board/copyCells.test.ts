import { describe, expect, test } from 'vitest';
import { freeCellsAround } from '../../../src/domain/board/copyCells';
import { openMap } from './moveFixtures';

const map = { ...openMap(5, 5), fog: false };
const at = (x: number, y: number, size = 1) => ({ x, y, size });

describe('the cells around a token for its copies', () => {
  test('are the nearest free ones: the sides before the corners, from the top left', () => {
    expect(freeCellsAround(map, [at(2, 2)], 1, { x: 2, y: 2 }, 4)).toStrictEqual([
      { x: 2, y: 1 },
      { x: 1, y: 2 },
      { x: 3, y: 2 },
      { x: 2, y: 3 },
    ]);
  });

  test('go on to the next ring when the first has no room, and skip the cells taken', () => {
    const others = [at(2, 2), at(2, 1), at(1, 2)];
    expect(freeCellsAround(map, others, 1, { x: 2, y: 2 }, 2)).toStrictEqual([
      { x: 3, y: 2 },
      { x: 2, y: 3 },
    ]);
  });

  test('never put two copies on the same cell, nor off the map', () => {
    const cells = freeCellsAround(map, [at(0, 0)], 1, { x: 0, y: 0 }, 3);
    expect(cells).toStrictEqual([
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ]);
  });

  test('keep the whole footprint of a large token free', () => {
    const cells = freeCellsAround(map, [at(0, 0, 2)], 2, { x: 0, y: 0 }, 1);
    expect(cells).toStrictEqual([{ x: 2, y: 0 }]);
  });

  test('are none when the map has not that much room', () => {
    expect(freeCellsAround(map, [at(2, 2)], 1, { x: 2, y: 2 }, 25)).toBeNull();
  });
});
