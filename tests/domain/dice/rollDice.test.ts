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

  it('rolls a d% as a d100', () => {
    const { outcome, asked } = roll('d%', [57]);
    expect(outcome.total).toBe(57);
    expect(asked).toStrictEqual([[1, 100]]);
  });

  it('subtracts constants and negative dice', () => {
    expect(roll('1d20-2', [10]).outcome.total).toBe(8);
    expect(roll('5-1d4', [3]).outcome.total).toBe(2);
    expect(roll('1d8-1d6', [8, 2]).outcome.total).toBe(6);
  });

  it('keeps the highest die and marks the others as discarded', () => {
    const { outcome } = roll('2d20kh1', [7, 15]);
    expect(outcome.dice).toStrictEqual([die(0, 20, 7, true), die(0, 20, 15)]);
    expect(outcome.total).toBe(15);
    expect(roll('2d20kh1', [15, 7]).outcome.dice).toStrictEqual([
      die(0, 20, 15),
      die(0, 20, 7, true),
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

  it('drops the lowest die of 4d6kh3', () => {
    const { outcome } = roll('4d6kh3', [3, 6, 1, 4]);
    expect(outcome.dice).toStrictEqual([
      die(0, 6, 3),
      die(0, 6, 6),
      die(0, 6, 1, true),
      die(0, 6, 4),
    ]);
    expect(outcome.total).toBe(13);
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

  it('keeps all the dice when asked to keep as many as were rolled', () => {
    const { outcome } = roll('2d6kh2', [1, 2]);
    expect(outcome.dice.map((d) => d.discarded)).toStrictEqual([false, false]);
    expect(outcome.total).toBe(3);
  });

  it('applies keep rules to their own term only', () => {
    const { outcome } = roll('2d20kh1+1d4', [3, 9, 2]);
    expect(outcome.dice).toStrictEqual([die(0, 20, 3, true), die(0, 20, 9), die(1, 4, 2)]);
    expect(outcome.total).toBe(11);
  });

  it('subtracts only the kept dice of a negative term', () => {
    expect(roll('10-2d6kh1', [2, 5]).outcome.total).toBe(5);
  });

  it.each([
    ['>=', 15, true],
    ['>=', 16, false],
    ['<=', 15, true],
    ['<=', 14, false],
    ['>', 14, true],
    ['>', 15, false],
    ['<', 16, true],
    ['<', 15, false],
    ['=', 15, true],
    ['=', 14, false],
    ['=', 16, false],
  ])('compares a total of 15 %s %i as %s', (operator, target, success) => {
    expect(roll(`1d20+5${operator}${target}`, [10]).outcome.success).toBe(success);
  });

  it('compares the total after keep rules and constants', () => {
    expect(roll('2d20kh1+5>=15', [4, 10]).outcome).toMatchObject({ total: 15, success: true });
    expect(roll('1d100<=45', [45]).outcome.success).toBe(true);
    expect(roll('1d100<=45', [46]).outcome.success).toBe(false);
  });

  it('reports no success when there is no comparison', () => {
    expect(roll('1d20', [20]).outcome.success).toBeNull();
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

    it('works without a slow face', () => {
      expect(verdicts('1d6[6-5]')).toStrictEqual(['miss', 'miss', 'miss', 'miss', 'hits', 'hits']);
    });

    it('does not depend on the order of the faces', () => {
      expect(verdicts('1d6[4-6-5(3)]')).toStrictEqual(verdicts('1d6[6-5-4(3)]'));
    });

    it('still gives the die and its total', () => {
      expect(roll('1d6[6-5-4(3)]', [3]).outcome).toStrictEqual({
        dice: [die(0, 6, 3)],
        total: 3,
        success: null,
        hit: 'hits-if-slow',
      });
    });
  });

  it('has no hit verdict without hit faces', () => {
    expect(roll('1d6', [6]).outcome.hit).toBeNull();
  });
});
