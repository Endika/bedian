import { describe, expect, test } from 'vitest';
import { createInCombat } from '../../../src/server/combat/inCombat';

describe('whether a campaign is in a combat', () => {
  test.each([['has none', null, false]])('a campaign that %s', async (_, current, expected) => {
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
