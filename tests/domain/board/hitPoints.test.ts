import { describe, expect, test } from 'vitest';
import {
  applyHpChange,
  fitHitPoints,
  hpStateOf,
  isTokenHp,
  MAX_TOKEN_HP,
  startingHp,
} from '../../../src/domain/board/hitPoints';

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

describe('applyHpChange', () => {
  const hp = { current: 10, max: 20 };

  test.each([
    ['damage', { kind: 'damage', amount: null }],
    ['heal', { kind: 'heal', amount: null }],
    ['set with no current', { kind: 'set', current: null, max: 20 }],
    ['set with no max', { kind: 'set', current: 5, max: null }],
    ['set with neither', { kind: 'set', current: null, max: null }],
  ] as const)('%s with a number missing is no change', (_, change) => {
    expect(applyHpChange(hp, change)).toBeNull();
  });

  test('damage takes the amount off', () => {
    expect(applyHpChange(hp, { kind: 'damage', amount: 4 })).toStrictEqual({ current: 6, max: 20 });
  });

  test('damage stops at 0, whether it lands there or goes past', () => {
    expect(applyHpChange(hp, { kind: 'damage', amount: 10 })).toStrictEqual({
      current: 0,
      max: 20,
    });
    expect(applyHpChange(hp, { kind: 'damage', amount: 11 })).toStrictEqual({
      current: 0,
      max: 20,
    });
    expect(applyHpChange(hp, { kind: 'damage', amount: 9999 })).toStrictEqual({
      current: 0,
      max: 20,
    });
  });

  test('healing adds the amount', () => {
    expect(applyHpChange(hp, { kind: 'heal', amount: 4 })).toStrictEqual({ current: 14, max: 20 });
  });

  test('healing stops at the maximum, whether it lands there or goes past', () => {
    expect(applyHpChange(hp, { kind: 'heal', amount: 10 })).toStrictEqual({ current: 20, max: 20 });
    expect(applyHpChange(hp, { kind: 'heal', amount: 11 })).toStrictEqual({ current: 20, max: 20 });
  });

  test('a creature below 0 is healed from 0', () => {
    expect(applyHpChange({ current: -8, max: 20 }, { kind: 'heal', amount: 5 })).toStrictEqual({
      current: 5,
      max: 20,
    });
  });

  test.each([0, -3, 1.5, Number.NaN])('an amount of %s is no change', (amount) => {
    expect(applyHpChange(hp, { kind: 'damage', amount })).toBeNull();
    expect(applyHpChange(hp, { kind: 'heal', amount })).toBeNull();
  });

  test('an amount of 1 is the least that counts', () => {
    expect(applyHpChange(hp, { kind: 'damage', amount: 1 })).toStrictEqual({ current: 9, max: 20 });
    expect(applyHpChange(hp, { kind: 'heal', amount: 1 })).toStrictEqual({ current: 11, max: 20 });
  });

  test('a creature with no hit points is neither damaged nor healed, but may be given some', () => {
    expect(applyHpChange(null, { kind: 'damage', amount: 3 })).toBeNull();
    expect(applyHpChange(null, { kind: 'heal', amount: 3 })).toBeNull();
    expect(applyHpChange(null, { kind: 'set', current: 3, max: 7 })).toStrictEqual({
      current: 3,
      max: 7,
    });
  });

  test('setting replaces both numbers', () => {
    expect(applyHpChange(hp, { kind: 'set', current: 3, max: 7 })).toStrictEqual({
      current: 3,
      max: 7,
    });
    expect(applyHpChange(hp, { kind: 'set', current: 0, max: 7 })).toStrictEqual({
      current: 0,
      max: 7,
    });
  });

  test.each([
    [-1, 7],
    [8, 7],
    [3, 0],
    [3, MAX_TOKEN_HP + 1],
    [1.5, 7],
  ])('setting %i of %i is refused', (current, max) => {
    expect(applyHpChange(hp, { kind: 'set', current, max })).toBeNull();
  });
});

describe('startingHp', () => {
  test('a creature starts with its average, whole', () => {
    expect(startingHp(45)).toStrictEqual({ current: 45, max: 45 });
    expect(startingHp(1)).toStrictEqual({ current: 1, max: 1 });
    expect(startingHp(MAX_TOKEN_HP)).toStrictEqual({ current: MAX_TOKEN_HP, max: MAX_TOKEN_HP });
  });

  test('no average is no count of hit points', () => {
    expect(startingHp(null)).toBeNull();
  });

  test.each([0, -4, 2.5, MAX_TOKEN_HP + 1, Number.NaN])(
    '%s is no count of hit points',
    (average) => {
      expect(startingHp(average)).toBeNull();
    },
  );
});

describe('fitHitPoints', () => {
  test('keeps what is left and the most when they fit', () => {
    expect(fitHitPoints(7, 20)).toStrictEqual({ current: 7, max: 20 });
    expect(fitHitPoints(0, 1)).toStrictEqual({ current: 0, max: 1 });
    expect(fitHitPoints(20, 20)).toStrictEqual({ current: 20, max: 20 });
  });

  test('stops what is left at 0 and at the most', () => {
    expect(fitHitPoints(-3, 20)).toStrictEqual({ current: 0, max: 20 });
    expect(fitHitPoints(21, 20)).toStrictEqual({ current: 20, max: 20 });
  });

  test('stops the most at what the database accepts, and what is left with it', () => {
    expect(fitHitPoints(MAX_TOKEN_HP + 5, MAX_TOKEN_HP + 10)).toStrictEqual({
      current: MAX_TOKEN_HP,
      max: MAX_TOKEN_HP,
    });
    expect(fitHitPoints(5, MAX_TOKEN_HP)).toStrictEqual({ current: 5, max: MAX_TOKEN_HP });
  });

  test.each([
    [5, 0],
    [5, -2],
    [5, 2.5],
    [2.5, 5],
    [Number.NaN, 5],
  ])('%s of %s is no count', (current, max) => {
    expect(fitHitPoints(current, max)).toBeNull();
  });
});
