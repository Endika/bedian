import { describe, expect, test } from 'vitest';
import { castSpell } from '../../../src/application/character/castSpell';
import { DEFAULT_TABLE_SETTINGS, type GmMode } from '../../../src/domain/campaign/tableSettings';
import type { AwardWrite } from '../../../src/server/ai/award';
import { createCastHandler } from '../../../src/server/rest/castHandler';
import { classLevels, makeCharacter } from '../../domain/character/characterFixtures';
import { sharedProfile } from '../../fakes/fakeProfiles';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const KAELA = 'd0000000-0000-4000-8000-000000000001';
const KEY = 'e0000000-0000-4000-8000-000000000001';
const ASK = { campaignId: CAMPAIGN, characterId: KAELA, requestKey: KEY, spellId: 'web', level: 2 };

const profile = await sharedProfile();
const kaela = makeCharacter({
  id: KAELA,
  name: 'Kaela',
  classes: [classLevels('wizard', 3)],
  spells: {
    byClass: { wizard: { cantripIds: [], preparedIds: ['web'], spellbookIds: [] } },
    bonusCantripIds: {},
  },
});

function setup({
  gmMode = 'humano' as GmMode,
  stale = 0,
  done = false,
  profileId = 'srd-5.2',
  character = kaela,
} = {}) {
  const written: AwardWrite[] = [];
  let reads = 0;
  const cast = createCastHandler({
    castSpell,
    awards: {
      sheet: async (campaignId, characterId) => {
        if (campaignId !== CAMPAIGN || characterId !== KAELA) return null;
        reads += 1;
        return { character, profileId, ownerId: 'ana', updatedAt: `t${reads}` };
      },
      done: async (campaignId, key) => done && campaignId === CAMPAIGN && key === KEY,
      write: async (award) => {
        written.push(award);
        return written.length <= stale ? 'stale' : 'written';
      },
    },
    profiles: { load: async (id) => (id === 'srd-5.2' ? profile : null) },
    tables: {
      load: async (id) =>
        id === CAMPAIGN ? { tableSettings: { ...DEFAULT_TABLE_SETTINGS, gmMode } } : null,
    },
  });
  return { cast, written };
}

describe('casting from the sheet', () => {
  test.each(['humano', 'copiloto'] as const)(
    'spends the slot, begins the concentration and is told as the person’s, with a GM %s',
    async (gmMode) => {
      const { cast, written } = setup({ gmMode });
      expect(await cast('ana', ASK)).toStrictEqual({ ok: true });
      expect(written).toStrictEqual([
        {
          campaignId: CAMPAIGN,
          requestKey: KEY,
          character: { ...kaela, spentSlots: { '2': 1 } },
          updatedAt: 't1',
          line: { of: 'spell', what: 'Telaraña', amount: 2 },
          concentrates: { spellId: 'web', level: 2 },
          castBy: 'ana',
        },
      ]);
    },
  );

  test('is done once however many times it is asked for with its key', async () => {
    const { cast, written } = setup({ done: true });
    expect(await cast('ana', ASK)).toStrictEqual({ ok: true });
    expect(written).toStrictEqual([]);
  });

  test('is worked out again over a sheet that changed, three times at most', async () => {
    const twice = setup({ stale: 2 });
    expect(await twice.cast('ana', ASK)).toStrictEqual({ ok: true });
    expect(twice.written.map(({ updatedAt }) => updatedAt)).toStrictEqual(['t1', 't2', 't3']);
    const always = setup({ stale: 9 });
    expect(await always.cast('ana', ASK)).toStrictEqual({ ok: false, error: 'conflict' });
    expect(always.written).toHaveLength(3);
  });

  const elsewhere = 'c0000000-0000-4000-8000-000000000002';
  test.each([
    ['invalid_request', { ...ASK, level: 10 }, {}, 'ana'],
    ['invalid_request', { ...ASK, spellId: 'Telaraña' }, {}, 'ana'],
    ['campaign_not_found', { ...ASK, campaignId: elsewhere }, {}, 'ana'],
    ['cast_by_ai', ASK, { gmMode: 'ia' as const }, 'ana'],
    ['invalid_target', { ...ASK, characterId: elsewhere }, {}, 'ana'],
    ['forbidden', ASK, {}, 'ben'],
    ['forbidden', ASK, { done: true }, 'ben'],
    ['unavailable', ASK, { profileId: 'house' }, 'ana'],
    ['spell_not_ready', { ...ASK, spellId: 'fly' }, {}, 'ana'],
    ['no_slots_left', { ...ASK, level: 3 }, {}, 'ana'],
  ])('is refused as %s', async (error, body, options, userId) => {
    const { cast, written } = setup(options);
    expect(await cast(userId, body)).toStrictEqual({ ok: false, error });
    expect(written).toStrictEqual([]);
  });
});
