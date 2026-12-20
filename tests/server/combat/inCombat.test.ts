import { describe, expect, test } from 'vitest';
import { createInCombat } from '../../../src/server/combat/inCombat';
import type { StoredCombat } from '../../../src/server/combat/ports';

const combat = { id: 'k1', campaignId: 'c1' } as StoredCombat;

describe('whether a campaign is in a combat', () => {
  test.each([
    ['has one', combat, true],
    ['has none', null, false],
  ])('a campaign that %s', async (_, current, expected) => {
    const asked: string[] = [];
    const inCombat = createInCombat({
      async current(campaignId) {
        asked.push(campaignId);
        return current;
      },
    });
    expect(await inCombat('c1')).toBe(expected);
    expect(asked).toStrictEqual(['c1']);
  });
});
