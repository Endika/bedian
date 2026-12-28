import { describe, expect, test } from 'vitest';
import {
  isFixedDamage,
  isPlainDamage,
  MAX_DAMAGE_LENGTH,
  mostOf,
  plusDamage,
} from '../../../src/domain/dice/plainDamage';

describe('a fixed damage', () => {
  test('is digits and nothing else', () => {
    expect(isFixedDamage('5')).toBe(true);
    expect(isFixedDamage('120')).toBe(true);
    for (const text of ['', '5a', 'a5', '-5', '1d4', '5 ', '1.5', '1+2']) {
      expect(isFixedDamage(text)).toBe(false);
    }
  });
});

describe('a plain damage', () => {
  test('is a number or dice and constants', () => {
    for (const text of ['5', '1d4', '2d6+3', '1d8-1', '2d6+1d4+2', '9'.repeat(MAX_DAMAGE_LENGTH)]) {
      expect(isPlainDamage(text)).toBe(true);
    }
  });

  test('has nothing to compare, keep or hit on, and is no text', () => {
    for (const text of ['   ', 'nada', '2d6>3', '2d20kh1', '2d20kl1', '1d6[6]', '5a', 'a5', ' 5']) {
      expect(isPlainDamage(text)).toBe(false);
    }
  });
});

test('a damage with points added is the same dice with a bigger constant', () => {
  const plus = (damage: string, added = 2) => plusDamage(damage, added);
  expect(
    ['1d8+3', '1d8', '1d8-1', '2d6-2', '1d12-3', '4', '-1'].map((one) => plus(one)),
  ).toStrictEqual(['1d8+5', '1d8+2', '1d8+1', '2d6', '1d12-1', '6', '1']);
  expect(plus('10d10+12', 4)).toBe('10d10+16');
});

test('the most of some dice is all of them at their highest', () => {
  expect(mostOf('5d8')).toBe('40');
  expect(mostOf('12d4')).toBe('48');
  expect(mostOf('70')).toBe('70');
});
