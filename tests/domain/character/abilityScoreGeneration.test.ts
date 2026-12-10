import { describe, expect, it } from 'vitest';
import {
  areValidDice,
  isPermutation,
  pointBuyCost,
  rollAbilityScores,
  scoreOfDice,
} from '../../../src/domain/character/abilityScoreGeneration';
import { seededRng } from '../../../src/domain/shared/seededRng';
import { sequenceRng } from '../../fakes/sequenceRng';
import { srdProfile } from './characterFixtures';

const profile = await srdProfile();
const { random, pointBuy } = profile.abilityScoreGeneration;

describe('scoreOfDice', () => {
  it('adds the highest dice and drops the rest', () => {
    expect(scoreOfDice([1, 6, 3, 5], 3)).toBe(14);
    expect(scoreOfDice([2, 2, 2, 2], 3)).toBe(6);
    expect(scoreOfDice([6, 6, 6, 1], 3)).toBe(18);
    expect(scoreOfDice([4, 1, 1, 1], 3)).toBe(6);
    expect(scoreOfDice([5, 3], 3)).toBe(8);
    expect(scoreOfDice([3, 5, 1], 1)).toBe(5);
  });

  it('does not reorder the dice it is given', () => {
    const dice = [1, 6, 3, 5];
    scoreOfDice(dice, 3);
    expect(dice).toEqual([1, 6, 3, 5]);
  });
});

describe('rollAbilityScores', () => {
  it('throws 4d6 six times, keeping the highest three of each', () => {
    const rng = sequenceRng([
      ...[6, 5, 4, 1],
      ...[3, 3, 3, 3],
      ...[1, 1, 1, 2],
      ...[6, 6, 6, 6],
      ...[2, 5, 1, 4],
      ...[1, 6, 1, 3],
    ]);
    expect(rollAbilityScores(random, rng)).toStrictEqual({
      dice: [
        [6, 5, 4, 1],
        [3, 3, 3, 3],
        [1, 1, 1, 2],
        [6, 6, 6, 6],
        [2, 5, 1, 4],
        [1, 6, 1, 3],
      ],
      scores: [15, 9, 4, 18, 11, 10],
    });
    expect(rng.asked).toHaveLength(24);
    expect(new Set(rng.asked.map((range) => range.join('-')))).toEqual(new Set(['1-6']));
  });

  it('uses the numbers of the method of the profile', () => {
    const rng = sequenceRng([2, 8, 5, 9, 1, 7]);
    const method = { ...random, rolls: 2, dice: 3, sides: 10, keepHighest: 2 };
    expect(rollAbilityScores(method, rng)).toStrictEqual({
      dice: [
        [2, 8, 5],
        [9, 1, 7],
      ],
      scores: [13, 16],
    });
    expect(new Set(rng.asked.map((range) => range.join('-')))).toEqual(new Set(['1-10']));
  });

  it('repeats the same scores for the same seed, for a replay', () => {
    const first = rollAbilityScores(random, seededRng(2026));
    expect(rollAbilityScores(random, seededRng(2026))).toStrictEqual(first);
    expect(rollAbilityScores(random, seededRng(2027))).not.toStrictEqual(first);
    expect(first.scores).toEqual(first.dice.map((set) => scoreOfDice(set, 3)));
  });

  it('gives scores that every roll the method allows could give', () => {
    for (let seed = 0; seed < 50; seed++) {
      const { dice, scores } = rollAbilityScores(random, seededRng(seed));
      expect(areValidDice(random, dice)).toBe(true);
      for (const score of scores) {
        expect(score).toBeGreaterThanOrEqual(3);
        expect(score).toBeLessThanOrEqual(18);
      }
    }
  });
});

describe('areValidDice', () => {
  const sets = (count: number, dice = 4, face = 3) =>
    Array.from({ length: count }, () => Array.from({ length: dice }, () => face));

  it('accepts the sets and dice of the method', () => {
    expect(areValidDice(random, sets(6))).toBe(true);
    expect(areValidDice(random, [...sets(5), [1, 6, 1, 6]])).toBe(true);
  });

  it('refuses a wrong number of sets or of dice in a set', () => {
    expect(areValidDice(random, sets(5))).toBe(false);
    expect(areValidDice(random, sets(7))).toBe(false);
    expect(areValidDice(random, [...sets(5), [3, 3, 3]])).toBe(false);
    expect(areValidDice(random, [...sets(5), [3, 3, 3, 3, 3]])).toBe(false);
  });

  it('refuses dice that are not whole or are off the faces', () => {
    for (const die of [0, 7, -2, 2.5, Number.NaN]) {
      expect(areValidDice(random, [...sets(5), [3, 3, 3, die]])).toBe(false);
    }
  });
});

describe('isPermutation', () => {
  it('holds the same numbers in any order', () => {
    expect(isPermutation([8, 10, 12, 13, 14, 15], [15, 14, 13, 12, 10, 8])).toBe(true);
    expect(isPermutation([15, 14, 13, 12, 10, 8], [15, 14, 13, 12, 10, 8])).toBe(true);
  });

  it('refuses another number, a repeat or a different length', () => {
    expect(isPermutation([15, 15, 13, 12, 10, 8], [15, 14, 13, 12, 10, 8])).toBe(false);
    expect(isPermutation([15, 14, 13, 12, 10, 9], [15, 14, 13, 12, 10, 8])).toBe(false);
    expect(isPermutation([15, 14, 13, 12, 10], [15, 14, 13, 12, 10, 8])).toBe(false);
    expect(isPermutation([9, 10], [10, 9, 8])).toBe(false);
  });

  it('compares numbers by value, not as text', () => {
    expect(isPermutation([10, 9], [9, 10])).toBe(true);
    expect(isPermutation([100, 9], [10, 90])).toBe(false);
  });
});

describe('pointBuyCost', () => {
  it('adds the cost of each score by the table of the profile', () => {
    expect(pointBuyCost([8, 8, 8, 8, 8, 8], profile.abilityScoreGeneration)).toBe(0);
    expect(pointBuyCost([15, 15, 15, 8, 8, 8], profile.abilityScoreGeneration)).toBe(27);
    expect(pointBuyCost([13, 13, 13, 12, 12, 12], profile.abilityScoreGeneration)).toBe(27);
    expect(pointBuyCost([15, 14, 13, 12, 10, 8], profile.abilityScoreGeneration)).toBe(
      9 + 7 + 5 + 4 + 2,
    );
    expect(pointBuyCost([9, 11], profile.abilityScoreGeneration)).toBe(4);
  });

  it('is null when a score is outside the table', () => {
    expect(pointBuyCost([15, 15, 15, 8, 8, 7], profile.abilityScoreGeneration)).toBeNull();
    expect(pointBuyCost([16, 8], profile.abilityScoreGeneration)).toBeNull();
    expect(pointBuyCost([8, 8.5], { pointBuy })).toBeNull();
  });

  it('follows the table of a house profile, not a fixed one', () => {
    const house = {
      pointBuy: {
        budget: 10,
        costs: [
          { score: 8, cost: 0 },
          { score: 9, cost: 5 },
        ],
      },
    };
    expect(pointBuyCost([9, 9, 8], house)).toBe(10);
    expect(pointBuyCost([10], house)).toBeNull();
  });
});
