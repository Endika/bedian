import { describe, expect, it } from 'vitest';
import { parseDiceSpec } from '../../../src/domain/dice/parseDiceSpec';
import type { RolledDie } from '../../../src/domain/dice/RollOutcome';
import { rollDice } from '../../../src/domain/dice/rollDice';
import { sequenceRng } from '../../fakes/sequenceRng';

const roll = (notation: string, values: number[]) => {
  const rng = sequenceRng(values);
  return { outcome: rollDice(parseDiceSpec(notation), rng), asked: rng.asked };
};
const die = (term: number, sides: number, value: number, discarded = false): RolledDie => ({
  term,
  sides,
  value,
  discarded,
});

describe('rollDice', () => {
  it('rolls each die in order asking for 1 to its sides', () => {
    const { outcome, asked } = roll('2d6+1d8+3', [4, 5, 7]);
    expect(outcome).toStrictEqual({
      dice: [die(0, 6, 4), die(0, 6, 5), die(1, 8, 7)],
      total: 19,
      success: null,
      hit: null,
    });
    expect(asked).toStrictEqual([
      [1, 6],
      [1, 6],
      [1, 8],
    ]);
  });

  it('keeps the lowest die for disadvantage', () => {
    const { outcome } = roll('2d20kl1', [7, 15]);
    expect(outcome.dice).toStrictEqual([die(0, 20, 7), die(0, 20, 15, true)]);
    expect(outcome.total).toBe(7);
    expect(roll('2d20kl1', [15, 7]).outcome.dice).toStrictEqual([
      die(0, 20, 15, true),
      die(0, 20, 7),
    ]);
  });

  it('keeps the earlier die when values tie', () => {
    expect(roll('3d6kh2', [4, 4, 4]).outcome.dice).toStrictEqual([
      die(0, 6, 4),
      die(0, 6, 4),
      die(0, 6, 4, true),
    ]);
    expect(roll('3d6kl2', [4, 4, 4]).outcome.dice).toStrictEqual([
      die(0, 6, 4),
      die(0, 6, 4),
      die(0, 6, 4, true),
    ]);
  });

  it('applies keep rules to their own term only', () => {
    const { outcome } = roll('2d20kh1+1d4', [3, 9, 2]);
    expect(outcome.dice).toStrictEqual([die(0, 20, 3, true), die(0, 20, 9), die(1, 4, 2)]);
    expect(outcome.total).toBe(11);
  });

  it.each([
    ['>', 14, true],
    ['>', 15, false],
    ['<', 16, true],
    ['<', 15, false],
    ['=', 15, true],
    ['=', 14, false],
  ])('compares a total of 15 %s %i as %s', (operator, target, success) => {
    expect(roll(`1d20+5${operator}${target}`, [10]).outcome.success).toBe(success);
  });

  it('compares the total after keep rules and constants', () => {
    expect(roll('2d20kh1+5>=15', [4, 10]).outcome).toMatchObject({ total: 15, success: true });
    expect(roll('1d100<=45', [45]).outcome.success).toBe(true);
    expect(roll('1d100<=45', [46]).outcome.success).toBe(false);
  });

  describe('house hit faces 1d6[6-5-4(3)]', () => {
    const verdicts = (notation: string) =>
      [1, 2, 3, 4, 5, 6].map((face) => roll(notation, [face]).outcome.hit);

    it('hits on the listed faces, hits a slow target on the extra one and misses the rest', () => {
      expect(verdicts('1d6[6-5-4(3)]')).toStrictEqual([
        'miss',
        'miss',
        'hits-if-slow',
        'hits',
        'hits',
        'hits',
      ]);
    });
  });
});
