import { describe, expect, test } from 'vitest';
import type { Trap } from '../../../src/domain/board/GridMap';
import { sameTrap } from '../../../src/domain/board/traps';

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
    ] as const) {
      expect(sameTrap(trap, other)).toBe(false);
    }
    expect(sameTrap(trap, undefined)).toBe(false);
    expect(sameTrap(undefined, trap)).toBe(false);
  });
});
