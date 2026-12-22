import { describe, expect, test } from 'vitest';
import { loadHomebrewTable } from '../../../src/application/campaign/homebrewTable';
import type { Services } from '../../../src/application/services';
import { DEFAULT_TABLE_SETTINGS, type GmMode } from '../../../src/domain/campaign/tableSettings';

describe('what a table says about the items of a character', () => {
  const mine = { characterId: 'kaela', itemId: 'a', content: 'x', verdict: 'accepted' };
  const load = (gmMode: GmMode, failing = '') =>
    loadHomebrewTable(
      {
        campaigns: {
          getSettings: async () =>
            failing === 'settings'
              ? { ok: false, error: failing }
              : { ok: true, value: { ...DEFAULT_TABLE_SETTINGS, gmMode } },
        },
        homebrew: {
          list: async () =>
            failing === 'rulings'
              ? { ok: false, error: failing }
              : { ok: true, value: [mine, { ...mine, characterId: 'brom' }] },
        },
      } as unknown as Services,
      'c1',
      'kaela',
    );

  test('is only what was decided on that character', async () => {
    expect(await load('humano')).toStrictEqual({
      campaignId: 'c1',
      humanGm: true,
      rulings: [mine],
    });
  });

  test('knows when no person runs it', async () => {
    expect((await load('ia')).humanGm).toBe(false);
  });

  test.each(['settings', 'rulings'])('fails when the %s cannot be read', async (failing) => {
    await expect(load('humano', failing)).rejects.toThrow(failing);
  });
});
