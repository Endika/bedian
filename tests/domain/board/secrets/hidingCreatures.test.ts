import { describe, expect, test } from 'vitest';
import {
  hidingDc,
  hidingZones,
  isDc,
  isHiding,
  withHidingZones,
} from '../../../../src/domain/board/secrets/hidingCreatures';
import type { PerceptionPolicy } from '../../../../src/domain/mechanics/PerceptionPolicy';
import { srdPerception } from '../../../../src/domain/mechanics/srd/srdPerception';
import { boardToken } from '../../../server/board/boardFixtures';
import { openMap } from '../moveFixtures';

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
    [15, true],
    [0, false],
    [31, false],
    [12.5, false],
    ['12', false],
    [null, false],
    [Number.NaN, false],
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

  test('covers the whole of its footprint, row by row', () => {
    expect(hidingZones([hider({ x: 2, y: 1, size: 2 })], 8)[0]?.cells).toStrictEqual([
      10, 11, 18, 19,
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

  test('is added after the zones of the map, which are not touched', () => {
    const map = {
      ...openMap(8, 8),
      zones: [{ id: 'losa', kind: 'trap' as const, name: 'L', dc: 10, skillId: null, cells: [1] }],
    };
    const walked = withHidingZones(map, [hider()]);
    expect(walked.zones.map(({ id }) => id)).toStrictEqual(['losa', 'lobo']);
    expect(map.zones).toHaveLength(1);
    expect(walked.width).toBe(8);
  });
});

describe('the difficulty that the Stealth of a creature makes', () => {
  test('is 10 plus its bonus, as the passive check of the rules', () => {
    expect(hidingDc(srdPerception, new Map([['stealth', 5]]))).toBe(15);
    expect(hidingDc(srdPerception, new Map([['stealth', -1]]))).toBe(9);
  });

  test('looks at the skill the policy says, not at another', () => {
    const policy = { ...srdPerception, hidingSkillId: 'sigilo' } as PerceptionPolicy;
    expect(
      hidingDc(
        policy,
        new Map([
          ['stealth', 9],
          ['sigilo', 2],
        ]),
      ),
    ).toBe(12);
  });

  test('counts a skill the creature lacks as 0', () => {
    expect(hidingDc(srdPerception, new Map([['perception', 9]]))).toBe(10);
  });

  test('stays within the difficulties a zone may have', () => {
    expect(hidingDc(srdPerception, new Map([['stealth', 20]]))).toBe(30);
    expect(hidingDc(srdPerception, new Map([['stealth', 21]]))).toBe(30);
    expect(hidingDc(srdPerception, new Map([['stealth', -9]]))).toBe(1);
    expect(hidingDc(srdPerception, new Map([['stealth', -10]]))).toBe(1);
  });
});
