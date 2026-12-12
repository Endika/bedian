import { describe, expect, test } from 'vitest';
import {
  bumped,
  currentScores,
  type IncreaseRule,
  increaseRule,
  spentOf,
} from '../../../../src/application/character/levelUp/increases';
import { fighterAt } from '../../../domain/character/levelUpFixtures';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const profile = await sharedProfile();
const feat = (id: string) =>
  profile.feats.find((f) => f.id === id) as (typeof profile.feats)[number];
const SCORES = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
const asi = increaseRule(feat('ability-score-improvement'), profile) as IncreaseRule;

describe('increaseRule', () => {
  test('an ability score improvement raises any score by up to two points in all', () => {
    expect(asi.perAbility).toBe(2);
    expect(asi.total).toBe(2);
    expect(asi.scoreMaximum).toBe(20);
    expect(asi.abilityIds).toStrictEqual(['str', 'dex', 'con', 'int', 'wis', 'cha']);
  });

  test('a feat that raises no score has no rule', () => {
    expect(
      increaseRule({ ...feat('ability-score-improvement'), abilityIncrease: null }, profile),
    ).toBeNull();
  });

  test('a feat of one point on some abilities', () => {
    const rule = increaseRule(
      {
        ...feat('ability-score-improvement'),
        abilityIncrease: { abilityIds: ['str', 'dex'], shapes: [[1]] },
      },
      profile,
    );
    expect(rule).toStrictEqual({
      abilityIds: ['str', 'dex'],
      perAbility: 1,
      total: 1,
      scoreMaximum: 20,
    });
  });
});

describe('the most one score may take', () => {
  const shapes = (...list: number[][]) =>
    increaseRule(
      {
        ...feat('ability-score-improvement'),
        abilityIncrease: { abilityIds: ['str', 'dex'], shapes: list },
      },
      profile,
    ) as IncreaseRule;

  test('is the largest first value of the shapes', () => {
    expect(shapes([2], [1, 1]).perAbility).toBe(2);
    expect(shapes([1, 1], [2]).perAbility).toBe(2);
  });

  test('stops a score at it even when the total would allow more', () => {
    const rule = shapes([1, 1]);
    expect(bumped({}, rule, 'str', 1, SCORES)).toStrictEqual({ str: 1 });
    expect(bumped({ str: 1 }, rule, 'str', 1, SCORES)).toStrictEqual({ str: 1 });
    expect(bumped({ str: 1 }, rule, 'dex', 1, SCORES)).toStrictEqual({ str: 1, dex: 1 });
  });
});

describe('spentOf', () => {
  test('adds the points', () => {
    expect(spentOf({})).toBe(0);
    expect(spentOf({ str: 1, dex: 1 })).toBe(2);
  });
});

describe('bumped', () => {
  test('gives and takes points one at a time', () => {
    expect(bumped({}, asi, 'str', 1, SCORES)).toStrictEqual({ str: 1 });
    expect(bumped({ str: 1 }, asi, 'dex', 1, SCORES)).toStrictEqual({ str: 1, dex: 1 });
    expect(bumped({ str: 1 }, asi, 'str', 1, SCORES)).toStrictEqual({ str: 2 });
    expect(bumped({ str: 2 }, asi, 'str', -1, SCORES)).toStrictEqual({ str: 1 });
    expect(bumped({ str: 1, dex: 1 }, asi, 'str', -1, SCORES)).toStrictEqual({ dex: 1 });
  });

  test('what the rule does not allow changes nothing', () => {
    const none = {};
    expect(bumped(none, asi, 'str', -1, SCORES)).toBe(none);
    const full = { str: 1, dex: 1 };
    expect(bumped(full, asi, 'con', 1, SCORES)).toBe(full);
    const two = { str: 2 };
    expect(bumped(two, asi, 'str', 1, SCORES)).toBe(two);
    const narrow: IncreaseRule = { abilityIds: ['str'], perAbility: 1, total: 1, scoreMaximum: 20 };
    expect(bumped({}, narrow, 'dex', 1, SCORES)).toStrictEqual({});
    expect(bumped({ str: 1 }, narrow, 'str', 1, SCORES)).toStrictEqual({ str: 1 });
  });

  test('the most one score takes can be as large as the total', () => {
    const rule: IncreaseRule = { abilityIds: ['str'], perAbility: 3, total: 3, scoreMaximum: 20 };
    expect(bumped({ str: 2 }, rule, 'str', 1, SCORES)).toStrictEqual({ str: 3 });
    expect(bumped({ str: 3 }, rule, 'str', 1, SCORES)).toStrictEqual({ str: 3 });
  });
});

describe('the maximum of a score', () => {
  const near = { ...SCORES, str: 19, dex: 20, con: 18 };

  test('a score of 19 takes one point and not two', () => {
    const one = bumped({}, asi, 'str', 1, near);
    expect(one).toStrictEqual({ str: 1 });
    expect(bumped(one, asi, 'str', 1, near)).toBe(one);
  });

  test('a score of 20 takes none, and 18 takes two', () => {
    const none = {};
    expect(bumped(none, asi, 'dex', 1, near)).toBe(none);
    expect(bumped(bumped({}, asi, 'con', 1, near), asi, 'con', 1, near)).toStrictEqual({ con: 2 });
  });

  test('a point may always be taken back', () => {
    expect(bumped({ dex: 1 }, asi, 'dex', -1, near)).toStrictEqual({});
  });

  test('an epic boon reaches 30', () => {
    const boon = increaseRule(feat('boon-of-combat-prowess'), profile) as IncreaseRule;
    expect(boon.scoreMaximum).toBe(30);
    expect(bumped({}, boon, 'str', 1, { ...SCORES, str: 29 })).toStrictEqual({ str: 1 });
    const stuck = {};
    expect(bumped(stuck, boon, 'str', 1, { ...SCORES, str: 30 })).toBe(stuck);
  });
});

describe('currentScores', () => {
  test('are the scores of the character with everything it has added', () => {
    expect(currentScores(fighterAt(1, 0), profile)).toStrictEqual({
      str: 17,
      dex: 14,
      con: 14,
      int: 8,
      wis: 10,
      cha: 12,
    });
  });
});
