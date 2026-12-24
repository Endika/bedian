import { describe, expect, test } from 'vitest';
import { slotFor, slotsOf, withSpentSlots } from '../../../src/domain/character/spellSlots';
import { makeCharacter } from './characterFixtures';

const stats = { spellSlots: [4, 2, 0], pactMagic: { slotLevel: 2, slots: 1 } };

describe('the slots of a character', () => {
  test('are told by level with what is left, those of the pact last and none of the levels without', () => {
    expect(slotsOf(stats, { '1': 1, '2': 5, pact: 1 })).toStrictEqual([
      { key: '1', level: 1, total: 4, left: 3 },
      { key: '2', level: 2, total: 2, left: 0 },
      { key: 'pact', level: 2, total: 1, left: 0 },
    ]);
  });

  test('are whole when nothing is said of what was spent', () => {
    expect(slotsOf({ spellSlots: [2], pactMagic: null })).toStrictEqual([
      { key: '1', level: 1, total: 2, left: 2 },
    ]);
  });
});

describe('the slot a spell takes', () => {
  const taken = (spent: Record<string, number>, level: number) =>
    slotFor(slotsOf(stats, spent), level)?.key;

  test('is the lowest that serves and is left', () => {
    expect(taken({}, 1)).toBe('1');
    expect(taken({ '1': 4, pact: 1 }, 1)).toBe('2');
    expect(taken({}, 3)).toBeUndefined();
    expect(taken({ '1': 4, '2': 2, pact: 1 }, 1)).toBeUndefined();
  });

  test('is of the pact when both are of its level, and never when a lower one serves', () => {
    expect(taken({}, 2)).toBe('pact');
    expect(taken({ pact: 1 }, 2)).toBe('2');
  });

  test('is the lowest whatever the order they come in', () => {
    const pool = (key: string, level: number) => ({ key, level, total: 1, left: 1 });
    expect(slotFor([pool('3', 3), pool('4', 4), pool('pact', 2)], 1)?.key).toBe('pact');
    expect(slotFor([pool('1', 1), pool('pact', 3)], 1)?.key).toBe('1');
  });
});

test('what is spent is kept by its kind, and nothing is said once none is', () => {
  const kaela = makeCharacter();
  const spent = withSpentSlots(withSpentSlots(kaela, '1', 2), 'pact', 1);
  expect(spent.spentSlots).toStrictEqual({ '1': 2, pact: 1 });
  expect(withSpentSlots(spent, 'pact', 0).spentSlots).toStrictEqual({ '1': 2 });
  expect(withSpentSlots(withSpentSlots(kaela, '1', 1), '1', 0)).toStrictEqual(kaela);
});
