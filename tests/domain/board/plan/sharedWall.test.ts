import { describe, expect, test } from 'vitest';
import { type Rect, sharedWall } from '../../../../src/domain/board/plan/sharedWall';

const rect = (x: number, y: number, width: number, height: number): Rect => ({
  x,
  y,
  width,
  height,
});

describe('sharedWall', () => {
  test('pairs the cells along a wall between a room and the one on its right, from the top', () => {
    expect(sharedWall(rect(0, 0, 3, 4), rect(3, 1, 2, 2))).toStrictEqual([
      { a: { x: 2, y: 1 }, b: { x: 3, y: 1 } },
      { a: { x: 2, y: 2 }, b: { x: 3, y: 2 } },
    ]);
  });

  test('keeps the first rectangle on the cells of the pairs when it is the one on the right', () => {
    expect(sharedWall(rect(3, 1, 2, 2), rect(0, 0, 3, 4))).toStrictEqual([
      { a: { x: 3, y: 1 }, b: { x: 2, y: 1 } },
      { a: { x: 3, y: 2 }, b: { x: 2, y: 2 } },
    ]);
  });

  test('pairs the cells along a wall between a room and the one below it, from the left', () => {
    expect(sharedWall(rect(0, 0, 4, 2), rect(1, 2, 5, 3))).toStrictEqual([
      { a: { x: 1, y: 1 }, b: { x: 1, y: 2 } },
      { a: { x: 2, y: 1 }, b: { x: 2, y: 2 } },
      { a: { x: 3, y: 1 }, b: { x: 3, y: 2 } },
    ]);
  });

  test('keeps the first rectangle on the cells of the pairs when it is the one below', () => {
    expect(sharedWall(rect(1, 2, 1, 3), rect(0, 0, 4, 2))).toStrictEqual([
      { a: { x: 1, y: 2 }, b: { x: 1, y: 1 } },
    ]);
  });

  test.each([
    ['rooms that touch only at a corner', rect(0, 0, 2, 2), rect(2, 2, 2, 2)],
    ['rooms with a gap between them', rect(0, 0, 2, 2), rect(3, 0, 2, 2)],
    ['rooms on a side but beyond the other one', rect(0, 0, 2, 2), rect(2, 2, 1, 1)],
    ['rooms one above the other with a gap between them', rect(0, 0, 2, 2), rect(0, 3, 2, 2)],
    [
      'rooms side by side with a gap between them and a row in common',
      rect(0, 0, 2, 2),
      rect(3, 1, 2, 2),
    ],
    ['rooms that are far apart', rect(0, 0, 2, 2), rect(10, 10, 2, 2)],
  ])('is empty for %s', (_, a, b) => {
    expect(sharedWall(a, b)).toStrictEqual([]);
    expect(sharedWall(b, a)).toStrictEqual([]);
  });
});
