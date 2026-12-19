import { describe, expect, test } from 'vitest';
import { attackSpec, criticalDamage, isFixed } from '../../../src/server/combat/attackDice';

describe('the notation of an attack roll', () => {
  test.each([
    ['normal', 5, '1d20+5'],
    ['normal', 0, '1d20+0'],
    ['normal', -3, '1d20-3'],
    ['advantage', 4, '2d20kh1+4'],
    ['disadvantage', -2, '2d20kl1-2'],
  ] as const)('%s with %i is %s', (mode, modifier, spec) => {
    expect(attackSpec(mode, modifier)).toBe(spec);
  });
});

describe('damage that is a number', () => {
  test('is only digits', () => {
    expect(isFixed('1')).toBe(true);
    expect(isFixed('12')).toBe(true);
    expect(isFixed('0')).toBe(true);
    expect(isFixed('1d6')).toBe(false);
    expect(isFixed('1+2')).toBe(false);
    expect(isFixed('-1')).toBe(false);
    expect(isFixed('')).toBe(false);
    expect(isFixed('3 ')).toBe(false);
  });
});

describe('the damage of a critical hit', () => {
  test.each([
    ['1d8+3', '2d8+3'],
    ['2d6+3', '4d6+3'],
    ['d8', '2d8'],
    ['1d6+1d4+2', '2d6+2d4+2'],
    ['2d6-1', '4d6-1'],
    ['10d6', '20d6'],
    ['1d%', '2d%'],
    ['1D8', '2d8'],
  ])('%s is %s: the dice twice over, what is added as it is', (damage, doubled) => {
    expect(criticalDamage(damage)).toBe(doubled);
  });

  test('leaves a number as it is', () => {
    expect(criticalDamage('5')).toBe('5');
  });
});
