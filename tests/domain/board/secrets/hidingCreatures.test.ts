import { describe, expect, test } from 'vitest';
import {
  hidingDc,
  hidingZones,
  isDc,
  isHiding,
} from '../../../../src/domain/board/secrets/hidingCreatures';
import { srdPerception } from '../../../../src/domain/mechanics/srd/srdPerception';
import { boardToken } from '../../../server/board/boardFixtures';

const hider = (overrides = {}) =>
  boardToken({
    id: 'lobo',
    side: 'foe',
    ownerId: null,
    label: 'Lobo',
    hidden: true,
    noticeDc: 12,
    ...overrides,
  });

describe('isDc', () => {
  test.each([
    [1, true],
    [30, true],
    [31, false],
  ])('%s is %s', (value, expected) => {
    expect(isDc(value)).toBe(expected);
  });
});

describe('a token that hides', () => {
  test('is hidden and has a difficulty: either alone is not enough', () => {
    expect(isHiding({ hidden: true, noticeDc: 10 })).toBe(true);
    expect(isHiding({ hidden: true, noticeDc: null })).toBe(false);
    expect(isHiding({ hidden: false, noticeDc: 10 })).toBe(false);
    expect(isHiding({ hidden: false, noticeDc: null })).toBe(false);
  });

  test('is a secret zone with its id, its name and its difficulty, on the cells it covers', () => {
    expect(hidingZones([hider({ x: 2, y: 1 })], 8)).toStrictEqual([
      { id: 'lobo', kind: 'secret', name: 'Lobo', dc: 12, skillId: null, cells: [10] },
    ]);
  });

  test('is left out when it is shown or has no difficulty', () => {
    const tokens = [
      hider({ id: 'a' }),
      hider({ id: 'b', hidden: false }),
      hider({ id: 'c', noticeDc: null }),
    ];
    expect(hidingZones(tokens, 8).map(({ id }) => id)).toStrictEqual(['a']);
  });
});

describe('the difficulty that the Stealth of a creature makes', () => {
  test('is 10 plus its bonus, as the passive check of the rules', () => {
    expect(hidingDc(srdPerception, new Map([['stealth', 5]]))).toBe(15);
    expect(hidingDc(srdPerception, new Map([['stealth', -1]]))).toBe(9);
  });
});
