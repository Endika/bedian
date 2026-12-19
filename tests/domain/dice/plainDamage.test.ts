import { describe, expect, test } from 'vitest';
import {
  isFixedDamage,
  isPlainDamage,
  MAX_DAMAGE_LENGTH,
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

  test('is at most forty characters and at least one', () => {
    expect(MAX_DAMAGE_LENGTH).toBe(40);
    expect(isPlainDamage('9'.repeat(41))).toBe(false);
    expect(isPlainDamage(`1d6${'+1'.repeat(20)}`)).toBe(false);
    expect(isPlainDamage('')).toBe(false);
  });

  test('has nothing to compare, keep or hit on, and is no text', () => {
    for (const text of ['   ', 'nada', '2d6>3', '2d20kh1', '2d20kl1', '1d6[6]', '5a', 'a5', ' 5']) {
      expect(isPlainDamage(text)).toBe(false);
    }
  });
});
