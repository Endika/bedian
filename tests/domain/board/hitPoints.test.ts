import { describe, expect, test } from 'vitest';
import { hpStateOf, isTokenHp, MAX_TOKEN_HP } from '../../../src/domain/board/hitPoints';

describe('hpStateOf', () => {
  test.each([
    [20, 20, 'unhurt'],
    [25, 20, 'unhurt'],
    [19, 20, 'hurt'],
    [11, 20, 'hurt'],
    [10, 20, 'bloodied'],
    [1, 20, 'bloodied'],
    [0, 20, 'down'],
    [-1, 20, 'down'],
    [-9999, 20, 'down'],
    [1, 1, 'unhurt'],
    [0, 1, 'down'],
    [3, 5, 'hurt'],
    [2, 5, 'bloodied'],
    [1, 2, 'bloodied'],
    [2, 3, 'hurt'],
    [1, 3, 'bloodied'],
  ] as const)('%i of %i is %s', (current, max, state) => {
    expect(hpStateOf(current, max)).toBe(state);
  });
});

describe('isTokenHp', () => {
  test.each([
    [10, 10, true],
    [0, 10, true],
    [-9999, 10, true],
    [-10000, 10, false],
    [11, 10, false],
    [1, 1, true],
    [0, 0, false],
    [1, 0, false],
    [9999, 9999, true],
    [9999, 10000, false],
    [1.5, 10, false],
    [1, 10.5, false],
    ['1', 10, false],
    [1, '10', false],
    [null, 10, false],
    [1, undefined, false],
    [Number.NaN, 10, false],
  ] as const)('%j of %j: %s', (current, max, ok) => {
    expect(isTokenHp(current, max)).toBe(ok);
  });

  test('the most is the one the database allows', () => {
    expect(MAX_TOKEN_HP).toBe(9999);
  });
});
