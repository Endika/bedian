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
    [11, 20, 'hurt'],
    [1, 1, 'unhurt'],
  ] as const)('%i of %i is %s', (current, max, state) => {
    expect(hpStateOf(current, max)).toBe(state);
  });
});

describe('isTokenHp', () => {
  test.each([
    [-9999, 10, true],
    [-10000, 10, false],
    [0, 0, false],
  ] as const)('%j of %j: %s', (current, max, ok) => {
    expect(isTokenHp(current, max)).toBe(ok);
  });

  test('the most is the one the database allows', () => {
    expect(MAX_TOKEN_HP).toBe(9999);
  });
});

describe('applyHpChange', () => {
  const hp = { current: 10, max: 20 };

  test.each([['set with no current', { kind: 'set', current: null, max: 20 }]] as const)(
    '%s with a number missing is no change',
    (_, change) => {
      expect(applyHpChange(hp, change)).toBeNull();
    },
  );

  test.each([-3])('an amount of %s is no change', (amount) => {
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
    [3, MAX_TOKEN_HP + 1],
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
});

describe('fitHitPoints', () => {
  test('keeps what is left and the most when they fit', () => {
    expect(fitHitPoints(7, 20)).toStrictEqual({ current: 7, max: 20 });
    expect(fitHitPoints(0, 1)).toStrictEqual({ current: 0, max: 1 });
    expect(fitHitPoints(20, 20)).toStrictEqual({ current: 20, max: 20 });
  });

  test.each([
    [5, -2],
    [2.5, 5],
  ])('%s of %s is no count', (current, max) => {
    expect(fitHitPoints(current, max)).toBeNull();
  });
});
