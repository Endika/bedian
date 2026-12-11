import { describe, expect, test } from 'vitest';
import {
  baseScores,
  diceView,
  nextPointBuyScore,
  pointBuyStatus,
  previousPointBuyScore,
  rolledOf,
  scoreValues,
  suggestedSlots,
} from '../../../../src/application/character/wizard/abilities';
import { emptyDraft, type WizardDraft } from '../../../../src/application/character/wizard/draft';
import { CHARACTER_ID, profile, SEED } from './wizardHarness';

const draft = (changes: Partial<WizardDraft> = {}): WizardDraft => ({
  ...emptyDraft(SEED, CHARACTER_ID),
  ...changes,
});

describe('the scores a method gives', () => {
  test('the array gives the array of the profile', () => {
    expect(scoreValues(draft(), profile)).toEqual([15, 14, 13, 12, 10, 8]);
  });

  test('the dice give the scores of the roll of the seed', () => {
    const rolled = draft({ method: 'rolled' });
    expect(rolledOf(rolled, profile).scores).toHaveLength(6);
    expect(scoreValues(rolled, profile)).toEqual(rolledOf(rolled, profile).scores);
    expect(scoreValues(rolled, profile).length).toBeGreaterThan(0);
  });

  test('a point buy gives none', () => {
    expect(scoreValues(draft({ method: 'point-buy' }), profile)).toEqual([]);
  });
});

describe('the base scores', () => {
  const slots = { str: 0, dex: 5, con: null, int: 1, wis: 2, cha: 3 };

  test('the array takes the score of each slot and leaves the empty ones null', () => {
    expect(baseScores(draft({ slots }), profile)).toEqual({
      str: 15,
      dex: 8,
      con: null,
      int: 14,
      wis: 13,
      cha: 12,
    });
  });

  test('the dice take the score of each slot', () => {
    const rolled = draft({ method: 'rolled', slots });
    const values = rolledOf(rolled, profile).scores;
    expect(baseScores(rolled, profile)).toEqual({
      str: values[0],
      dex: values[5],
      con: null,
      int: values[1],
      wis: values[2],
      cha: values[3],
    });
  });

  test('a point buy takes its own scores and ignores the slots', () => {
    const bought = draft({
      method: 'point-buy',
      slots,
      pointBuy: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
    });
    expect(baseScores(bought, profile)).toEqual({
      str: 15,
      dex: 14,
      con: 13,
      int: 12,
      wis: 10,
      cha: 8,
    });
  });
});

describe('the point buy', () => {
  test('goes up and down the table in order, and stops at both ends', () => {
    expect(nextPointBuyScore(profile, 7)).toBe(8);
    const reversed = {
      ...profile,
      abilityScoreGeneration: {
        ...profile.abilityScoreGeneration,
        pointBuy: {
          ...profile.abilityScoreGeneration.pointBuy,
          costs: [...profile.abilityScoreGeneration.pointBuy.costs].reverse(),
        },
      },
    };
    expect(nextPointBuyScore(reversed, 8)).toBe(9);
    expect(previousPointBuyScore(reversed, 9)).toBe(8);
    expect(nextPointBuyScore(profile, 8)).toBe(9);
    expect(nextPointBuyScore(profile, 13)).toBe(14);
    expect(nextPointBuyScore(profile, 14)).toBe(15);
    expect(nextPointBuyScore(profile, 15)).toBeNull();
    expect(previousPointBuyScore(profile, 16)).toBe(15);
    expect(previousPointBuyScore(profile, 15)).toBe(14);
    expect(previousPointBuyScore(profile, 9)).toBe(8);
    expect(previousPointBuyScore(profile, 8)).toBeNull();
  });

  test('a fresh buy has all the budget', () => {
    const status = pointBuyStatus(draft(), profile);
    expect(status.budget).toBe(27);
    expect(status.spent).toBe(0);
    expect(status.remaining).toBe(27);
    expect(status.canLower).toEqual({
      str: false,
      dex: false,
      con: false,
      int: false,
      wis: false,
      cha: false,
    });
    expect(status.canRaise).toEqual({
      str: true,
      dex: true,
      con: true,
      int: true,
      wis: true,
      cha: true,
    });
  });

  test('a raise that spends exactly what is left is allowed, one that spends more is not', () => {
    // 15, 15, 15 cost 27: nothing more can be raised and the ones at 15 have nowhere to go.
    const spent = pointBuyStatus(
      draft({ pointBuy: { str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 } }),
      profile,
    );
    expect(spent.spent).toBe(27);
    expect(spent.remaining).toBe(0);
    expect(spent.canRaise).toEqual({
      str: false,
      dex: false,
      con: false,
      int: false,
      wis: false,
      cha: false,
    });
    expect(spent.canLower.str).toBe(true);
    expect(spent.canLower.int).toBe(false);

    // Two points left: 14 to 15 costs exactly two.
    const almost = pointBuyStatus(
      draft({ pointBuy: { str: 15, dex: 15, con: 14, int: 8, wis: 8, cha: 8 } }),
      profile,
    );
    expect(almost.remaining).toBe(2);
    expect(almost.canRaise.con).toBe(true);
    expect(almost.canRaise.int).toBe(true);

    const tight = pointBuyStatus(
      draft({ pointBuy: { str: 15, dex: 15, con: 13, int: 9, wis: 9, cha: 9 } }),
      profile,
    );
    expect(tight.remaining).toBe(1);
    expect(tight.canRaise.cha).toBe(true);
    expect(tight.canRaise.con).toBe(false);
  });

  test('a score at the top of the table cannot be raised even with budget left', () => {
    const status = pointBuyStatus(
      draft({ pointBuy: { str: 15, dex: 8, con: 8, int: 8, wis: 8, cha: 8 } }),
      profile,
    );
    expect(status.remaining).toBe(18);
    expect(status.canRaise.str).toBe(false);
    expect(status.canRaise.dex).toBe(true);
  });
});

describe('the suggested slots', () => {
  test('place the array as the class usually takes it', () => {
    expect(suggestedSlots('barbarian', profile)).toEqual({
      str: 0,
      con: 1,
      dex: 2,
      wis: 3,
      int: 4,
      cha: 5,
    });
  });

  test('are none for a class without a suggestion or without a class', () => {
    expect(suggestedSlots('nobody', profile)).toBeNull();
    expect(suggestedSlots(null, profile)).toBeNull();
  });
});

describe('the dice of a roll', () => {
  test('marks the lowest ones as dropped, in the order they fell', () => {
    expect(diceView([3, 6, 1, 4], 3)).toEqual([
      { value: 3, dropped: false },
      { value: 6, dropped: false },
      { value: 1, dropped: true },
      { value: 4, dropped: false },
    ]);
  });

  test('drops only the first of the lowest when they tie', () => {
    expect(diceView([2, 5, 2, 2], 3)).toEqual([
      { value: 2, dropped: true },
      { value: 5, dropped: false },
      { value: 2, dropped: false },
      { value: 2, dropped: false },
    ]);
  });

  test('drops as many as the method leaves out', () => {
    expect(diceView([5, 1, 3, 2], 2).map(({ dropped }) => dropped)).toEqual([
      false,
      true,
      false,
      true,
    ]);
    expect(diceView([4, 4], 2)).toEqual([
      { value: 4, dropped: false },
      { value: 4, dropped: false },
    ]);
    expect(diceView([], 3)).toEqual([]);
  });
});
