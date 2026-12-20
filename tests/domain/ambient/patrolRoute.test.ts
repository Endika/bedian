import { describe, expect, test } from 'vitest';
import { MAX_ROUTE_POINTS, patrolCycle } from '../../../src/domain/ambient/patrolRoute';

const line = (length: number) => Array.from({ length }, (_, index) => ({ x: index * 4, y: 0 }));

describe('the order a patrol walks its route in', () => {
  test('a route of one point is a place to stand', () => {
    expect(patrolCycle(line(1))).toStrictEqual([0]);
  });

  test('a route of two points goes there and back', () => {
    expect(patrolCycle(line(2))).toStrictEqual([0, 1]);
  });

  test('a route that does not come back to its start goes there and back, neither end twice in a row', () => {
    expect(patrolCycle(line(3))).toStrictEqual([0, 1, 2, 1]);
    expect(patrolCycle(line(5))).toStrictEqual([0, 1, 2, 3, 4, 3, 2, 1]);
  });

  test('a route whose last point touches its first goes round', () => {
    const ring = [
      { x: 5, y: 5 },
      { x: 9, y: 5 },
      { x: 9, y: 9 },
      { x: 5, y: 6 },
    ];
    expect(patrolCycle(ring)).toStrictEqual([0, 1, 2, 3]);
  });

  test.each([
    ['beside the first, in a row', { x: 6, y: 5 }],
    ['beside the first, in a column', { x: 5, y: 6 }],
    ['diagonal to the first', { x: 6, y: 6 }],
    ['on the first', { x: 5, y: 5 }],
  ])('a last point %s closes the route', (_, last) => {
    const route = [{ x: 5, y: 5 }, { x: 9, y: 5 }, last];
    expect(patrolCycle(route)).toStrictEqual([0, 1, 2]);
  });

  test.each([
    ['two cells away in a row', { x: 7, y: 5 }],
    ['two cells away in a column', { x: 5, y: 7 }],
    ['three cells to the left', { x: 2, y: 5 }],
    ['three cells above', { x: 5, y: 2 }],
    ['one cell across and three down', { x: 6, y: 8 }],
  ])('a last point %s does not', (_, last) => {
    const route = [{ x: 5, y: 5 }, { x: 9, y: 5 }, last];
    expect(patrolCycle(route)).toStrictEqual([0, 1, 2, 1]);
  });

  test('two points that touch are there and back all the same, not a ring', () => {
    expect(
      patrolCycle([
        { x: 5, y: 5 },
        { x: 6, y: 5 },
      ]),
    ).toStrictEqual([0, 1]);
  });

  test('the longest round is 38 steps, which the database keeps', () => {
    expect(MAX_ROUTE_POINTS).toBe(20);
    expect(patrolCycle(line(MAX_ROUTE_POINTS))).toHaveLength(38);
  });
});
