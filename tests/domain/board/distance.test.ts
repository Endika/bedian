import { describe, expect, test } from 'vitest';
import { cellsBetween, distanceFeet, nearestCell } from '../../../src/domain/board/distance';

const at = (x: number, y: number, size = 1) => ({ x, y, size });

describe('the cells between two creatures', () => {
  test.each([
    ['the same cell', at(1, 1), at(1, 1), 0],
    ['the next one', at(0, 0), at(1, 0), 1],
    ['a diagonal, as a straight step', at(0, 0), at(3, 3), 3],
    ['the larger of the two gaps', at(0, 0), at(2, 7), 7],
    ['a large creature, from its right', at(2, 2, 2), at(4, 2), 1],
    ['a large creature, from its corner', at(2, 2, 2), at(4, 4), 1],
    ['a large creature, from its left', at(2, 2, 2), at(1, 3), 1],
    ['a large creature, from afar', at(2, 2, 2), at(6, 3), 3],
    ['a large creature, from inside', at(2, 2, 2), at(3, 3), 0],
  ])('count %s', (_, a, b, cells) => {
    expect(cellsBetween(a, b)).toBe(cells);
    expect(cellsBetween(b, a)).toBe(cells);
  });

  test('are measured in the feet of the cells of the map', () => {
    expect(distanceFeet({ cellFeet: 5 }, at(0, 0), at(3, 0))).toBe(15);
    expect(distanceFeet({ cellFeet: 10 }, at(0, 0), at(3, 0))).toBe(30);
  });
});

test.each([
  ['before it', { x: 1, y: 2 }, { x: 4, y: 5 }],
  ['past it', { x: 9, y: 8 }, { x: 6, y: 7 }],
  ['beside it', { x: 5, y: 1 }, { x: 5, y: 5 }],
])('the nearest cell of a big creature, from %s', (_, from, cell) => {
  expect(nearestCell(from, at(4, 5, 3))).toEqual(cell);
});
