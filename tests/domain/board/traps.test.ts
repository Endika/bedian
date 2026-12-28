import { describe, expect, test } from 'vitest';
import type { Trap } from '../../../src/domain/board/GridMap';
import { burstStart, sameTrap } from '../../../src/domain/board/traps';

const trap: Trap = {
  abilityId: 'dex',
  dc: 13,
  damage: '2d10',
  damageTypeId: 'bludgeoning',
  halfOnSuccess: true,
  conditionId: null,
  rearms: false,
};

describe('two traps', () => {
  test('are the same when they do the same, and so are two zones without one', () => {
    expect(sameTrap(trap, { ...trap })).toBe(true);
    expect(sameTrap(trap, trap)).toBe(true);
    expect(sameTrap(undefined, undefined)).toBe(true);
  });

  test('are not the same when any of what they do differs, or only one is there', () => {
    for (const other of [
      { ...trap, abilityId: 'con' },
      { ...trap, dc: 14 },
      { ...trap, damage: '1d6' },
      { ...trap, damageTypeId: 'fire' },
      { ...trap, halfOnSuccess: false },
      { ...trap, conditionId: 'prone' },
      { ...trap, rearms: true },
      { ...trap, burstFeet: 10 },
    ] as const) {
      expect(sameTrap(trap, other)).toBe(false);
    }
    expect(sameTrap(trap, undefined)).toBe(false);
    expect(sameTrap(undefined, trap)).toBe(false);
  });
});

describe('a burst', () => {
  const at = (x: number, y: number) => y * 10 + x;
  const start = (...cells: number[]) => burstStart({ width: 10 }, { cells });

  test('starts from the middle of its zone', () => {
    expect(start(at(4, 7))).toStrictEqual({ x: 4, y: 7 });
    expect(start(at(2, 3), at(3, 3), at(4, 3))).toStrictEqual({ x: 3, y: 3 });
    expect(start(at(2, 3), at(2, 4), at(2, 5))).toStrictEqual({ x: 2, y: 4 });
  });

  test('starts from a cell of the zone, the first of those as near', () => {
    expect(start(at(2, 3), at(3, 3))).toStrictEqual({ x: 2, y: 3 });
    expect(start(at(1, 1), at(5, 1), at(6, 1))).toStrictEqual({ x: 5, y: 1 });
  });
});
