import { describe, expect, test } from 'vitest';
import { patrolCycle } from '../../../src/domain/ambient/patrolRoute';

const line = (length: number) => Array.from({ length }, (_, index) => ({ x: index * 4, y: 0 }));

describe('the order a patrol walks its route in', () => {
  test('a route of one point is a place to stand', () => {
    expect(patrolCycle(line(1))).toStrictEqual([0]);
  });

  test('a route that does not come back to its start goes there and back, neither end twice in a row', () => {
    expect(patrolCycle(line(3))).toStrictEqual([0, 1, 2, 1]);
    expect(patrolCycle(line(5))).toStrictEqual([0, 1, 2, 3, 4, 3, 2, 1]);
  });

  test.each([['beside the first, in a column', { x: 5, y: 6 }]])(
    'a last point %s closes the route',
    (_, last) => {
      const route = [{ x: 5, y: 5 }, { x: 9, y: 5 }, last];
      expect(patrolCycle(route)).toStrictEqual([0, 1, 2]);
    },
  );

  test.each([['one cell across and three down', { x: 6, y: 8 }]])(
    'a last point %s does not',
    (_, last) => {
      const route = [{ x: 5, y: 5 }, { x: 9, y: 5 }, last];
      expect(patrolCycle(route)).toStrictEqual([0, 1, 2, 1]);
    },
  );
});
