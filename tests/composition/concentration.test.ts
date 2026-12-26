import { expect, test } from 'vitest';
import { composeConcentration } from '../../src/composition/concentration';
import type { ServerConcentrationApi } from '../../src/infrastructure/supabase/serverConcentrations';
import { ARIA, CAMPAIGN, world } from '../server/combat/world';

test('a character that falls lets go of the spell it keeps up, in the database too', async () => {
  const asked: unknown[] = [];
  const api = {
    from: () => ({
      select: () => ({
        in: async () => ({
          data: [{ character_id: 'ch-aria', spell_id: 'web', level: 2 }],
          error: null,
        }),
      }),
      delete: () => ({
        eq: async (...column: unknown[]) => {
          asked.push(column);
          return { data: null, error: null };
        },
      }),
    }),
  } as unknown as ServerConcentrationApi;
  const w = world();
  const { combats } = composeConcentration(api, {
    store: w.boards,
    combats: w.combats,
    fighters: w.fighters,
    roller: w.dice.roller,
    sha256: w.aiDeps.sha256,
    log: (code) => asked.push(code),
    onLost: (campaignId, spell) => asked.push([campaignId, spell]),
  });
  w.token(ARIA).hpCurrent = 0;
  await combats.applyOutside({
    campaignId: CAMPAIGN,
    boardId: w.boards.board.id,
    requestKey: 'f0000000-0000-4000-8000-0000000000e1',
    boardVersion: w.boards.board.version,
    tokens: [{ id: ARIA, blows: [3] }],
    sheets: [],
    events: [{ actor: { kind: 'ai_gm' }, kind: 'combat_effect', visibility: 'all', body: {} }],
  });
  expect(asked).toStrictEqual([
    ['character_id', 'ch-aria'],
    [CAMPAIGN, 'Aria: web'],
  ]);
});
