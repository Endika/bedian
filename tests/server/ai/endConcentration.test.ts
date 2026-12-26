import { expect, test } from 'vitest';
import type { AwardSheet } from '../../../src/server/ai/award';
import { createEndConcentration } from '../../../src/server/ai/endConcentration';

const context = { userId: 'gm', campaignId: 'c1', boardId: 'b1' };
const call = (characterId: string) => ({
  id: 'call',
  name: 'end_concentration',
  args: { characterId },
});

function setup() {
  const ended: string[] = [];
  const run = createEndConcentration({
    awards: {
      sheet: async (campaignId, characterId) =>
        campaignId === 'c1' && characterId !== 'stranger' ? ({} as AwardSheet) : null,
    },
    concentrations: {
      of: async (ids) =>
        ids
          .filter((id) => id !== 'idle')
          .map((characterId) => ({ characterId, spellId: 'web', level: 2 })),
      end: async (characterId) => {
        ended.push(characterId);
      },
    },
  });
  return { run, ended };
}

test('lets go of the spell, and says which one it was', async () => {
  const { run, ended } = setup();
  expect(await run(context, call('k1'))).toMatchObject({ ok: true, data: { spell: 'web' } });
  expect(ended).toStrictEqual(['k1']);
});

test('is refused for a stranger to the table and for one that keeps up nothing', async () => {
  const { run, ended } = setup();
  expect(await run(context, call('stranger'))).toMatchObject({
    ok: false,
    code: 'character_not_found',
  });
  expect(await run(context, call('idle'))).toMatchObject({ ok: false, code: 'not_concentrating' });
  expect(ended).toStrictEqual([]);
});
