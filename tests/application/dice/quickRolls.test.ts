import { describe, expect, test } from 'vitest';
import {
  ADVANTAGE,
  DEFAULT_PURPOSE_LABEL,
  DISADVANTAGE,
  firstSides,
  PURPOSE_MAX_LENGTH,
  QUICK_DICE,
} from '../../../src/application/dice/quickRolls';
import { parseDiceSpec } from '../../../src/domain/dice/parseDiceSpec';
import { MAX_PURPOSE_LENGTH } from '../../../src/server/dice/rollBody';

describe('quick rolls', () => {
  test('are the seven dice, each a single die', () => {
    expect(QUICK_DICE.map((roll) => roll.label)).toEqual([
      'd4',
      'd6',
      'd8',
      'd10',
      'd12',
      'd20',
      'd100',
    ]);
    expect(QUICK_DICE.map((roll) => roll.spec)).toEqual([
      '1d4',
      '1d6',
      '1d8',
      '1d10',
      '1d12',
      '1d20',
      '1d100',
    ]);
    expect(QUICK_DICE.map((roll) => roll.name)).toEqual([
      'Tirar un d4',
      'Tirar un d6',
      'Tirar un d8',
      'Tirar un d10',
      'Tirar un d12',
      'Tirar un d20',
      'Tirar un d100',
    ]);
  });

  test('advantage and disadvantage keep the highest or the lowest of two d20', () => {
    expect(ADVANTAGE).toEqual({
      label: 'Ventaja',
      spec: '2d20kh1',
      name: 'Tirar con ventaja: dos d20, te quedas con el más alto',
    });
    expect(DISADVANTAGE).toEqual({
      label: 'Desventaja',
      spec: '2d20kl1',
      name: 'Tirar con desventaja: dos d20, te quedas con el más bajo',
    });
  });

  test('every notation is one the server reads', () => {
    for (const { spec } of [...QUICK_DICE, ADVANTAGE, DISADVANTAGE]) {
      expect(() => parseDiceSpec(spec)).not.toThrow();
    }
  });

  test('the purpose limit is the server one', () => {
    expect(PURPOSE_MAX_LENGTH).toBe(MAX_PURPOSE_LENGTH);
    expect(DEFAULT_PURPOSE_LABEL).toBe('Tirada libre');
  });
});

describe('firstSides', () => {
  test('reads the sides of the first dice term', () => {
    expect(firstSides('1d6')).toBe(6);
    expect(firstSides('2D20kh1+5>=15')).toBe(20);
    expect(firstSides('3+1d8+2d4')).toBe(8);
    expect(firstSides('d%')).toBe(100);
    expect(firstSides('1d100')).toBe(100);
    expect(firstSides('1d1000')).toBe(1000);
  });

  test('is a d20 when there is nothing to read', () => {
    expect(firstSides('')).toBe(20);
    expect(firstSides('hola')).toBe(20);
  });
});
