import { expect, test } from 'vitest';
import { homebrewTables } from '../../../src/infrastructure/supabase/serverHomebrewTables';
import { homebrewApi } from './homebrewApi';

const row = (character_id: string, item_id: string) => ({
  character_id,
  item_id,
  content: 'x',
  verdict: 'accepted' as const,
});

test('each character has the decisions on its own items, at the table asked for', async () => {
  const { api, asked } = homebrewApi({ rulings: [row('a', 'h1'), row('b', 'h2')] });
  const tableOf = await homebrewTables(api, 'c1', ['a', 'b']);
  expect(tableOf('b')).toStrictEqual({
    campaignId: 'c1',
    humanGm: true,
    rulings: [{ itemId: 'h2', content: 'x', verdict: 'accepted' }],
  });
  expect(asked).toStrictEqual([
    [
      'homebrew_rulings',
      'character_id, item_id, content, verdict',
      'campaign_id',
      'c1',
      'character_id',
      ['a', 'b'],
    ],
    ['campaigns', 'gm_mode', 'id', 'c1'],
  ]);
});

test.each([
  ['humano', true],
  ['copiloto', true],
  ['ia', false],
])('a table run in the mode %s has a person as game master: %s', async (gmMode, humanGm) => {
  const { api } = homebrewApi({ gmMode });
  expect((await homebrewTables(api, 'c1', ['a']))('a')).toMatchObject({ humanGm, rulings: [] });
});

test.each([
  { failing: 'homebrew_rulings' as const },
  { failing: 'campaigns' as const },
  { rulings: null },
  { gmMode: null },
])('says so when it cannot be read: %j', async (setup) => {
  await expect(homebrewTables(homebrewApi(setup).api, 'c1', ['a'])).rejects.toThrow(
    'homebrew lookup failed',
  );
});
