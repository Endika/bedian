import { describe, expect, test } from 'vitest';
import {
  DEATH_SAVE_LIMIT,
  isConditionList,
  isDeathSaves,
  isExhaustion,
  MAX_CONDITION_ID,
  MAX_CONDITIONS,
  MAX_EXHAUSTION,
  NO_CONDITIONS,
  NO_DEATH_SAVES,
  shownDeathSaves,
} from '../../../src/domain/board/tokenConditions';

describe('the limits', () => {
  test('are those of the database', () => {
    expect([MAX_CONDITIONS, MAX_CONDITION_ID, MAX_EXHAUSTION, DEATH_SAVE_LIMIT]).toStrictEqual([
      15, 40, 6, 3,
    ]);
  });

  test('a token starts with no condition and no death save', () => {
    expect(NO_CONDITIONS).toStrictEqual([]);
    expect(NO_DEATH_SAVES).toStrictEqual({ successes: 0, failures: 0, stable: false });
  });
});

describe('isConditionList', () => {
  const ids = (count: number) => Array.from({ length: count }, (_, i) => `c${i}`);

  test('accepts none, and slugs up to the most', () => {
    expect(isConditionList([])).toBe(true);
    expect(isConditionList(['prone', 'half-cover-2'])).toBe(true);
    expect(isConditionList(ids(MAX_CONDITIONS))).toBe(true);
    expect(isConditionList(['a'.repeat(MAX_CONDITION_ID)])).toBe(true);
  });

  test('refuses one condition more than the most', () => {
    expect(isConditionList(ids(MAX_CONDITIONS + 1))).toBe(false);
  });

  test('refuses an id of one character more than the most', () => {
    expect(isConditionList(['a'.repeat(MAX_CONDITION_ID + 1)])).toBe(false);
  });

  test.each([
    ['capitals', 'Prone'],
    ['a space', 'two words'],
    ['a leading dash', '-prone'],
    ['a trailing dash', 'prone-'],
    ['a double dash', 'a--b'],
    ['an underscore', 'a_b'],
    ['nothing', ''],
    ['a number', 7],
    ['null', null],
  ])('refuses an id with %s', (_, id) => {
    expect(isConditionList([id])).toBe(false);
  });

  test('refuses what is no list', () => {
    expect(isConditionList('prone')).toBe(false);
    expect(isConditionList(null)).toBe(false);
    expect(isConditionList({ length: 0 })).toBe(false);
  });
});

describe('isExhaustion', () => {
  test.each([0, 1, 6])('accepts %s', (level) => {
    expect(isExhaustion(level)).toBe(true);
  });

  test.each([-1, 7, 1.5, '2', null])('refuses %j', (level) => {
    expect(isExhaustion(level)).toBe(false);
  });
});

describe('isDeathSaves', () => {
  const saves = { successes: 1, failures: 2, stable: false };

  test('accepts the limits', () => {
    expect(isDeathSaves(saves)).toBe(true);
    expect(isDeathSaves({ successes: 0, failures: 0, stable: true })).toBe(true);
    expect(isDeathSaves({ successes: 3, failures: 3, stable: false })).toBe(true);
  });

  test.each([
    ['a fourth success', { ...saves, successes: 4 }],
    ['a fourth failure', { ...saves, failures: 4 }],
    ['a negative success', { ...saves, successes: -1 }],
    ['a negative failure', { ...saves, failures: -1 }],
    ['a fractional count', { ...saves, successes: 0.5 }],
    ['a stable that is no boolean', { ...saves, stable: 0 }],
    ['a key more', { ...saves, extra: 1 }],
    ['a key less', { successes: 1, failures: 2 }],
    ['null', null],
    ['text', 'saves'],
    ['nothing', undefined],
  ])('refuses %s', (_, value) => {
    expect(isDeathSaves(value)).toBe(false);
  });
});

describe('shownDeathSaves', () => {
  const saves = { successes: 1, failures: 2, stable: true };

  test('tells those of the party as they are', () => {
    expect(shownDeathSaves(saves, true)).toStrictEqual(saves);
  });

  test('tells none of anyone else', () => {
    expect(shownDeathSaves(saves, false)).toStrictEqual(NO_DEATH_SAVES);
  });
});
