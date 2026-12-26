import { expect, test } from 'vitest';
import { composeTurnFlow } from '../../src/composition/turnFlow';
import { CONCENTRATING } from '../../src/domain/board/tokenConditions';
import { srdCombat } from '../../src/domain/mechanics/srd/srdCombat';
import type { ServerLastingApi } from '../../src/infrastructure/supabase/serverLastingEffects';
import { createEndTurnHandler } from '../../src/server/combat/endTurnHandler';
import { ARIA, CAMPAIGN, cast, GM, KEY, KEY2, ORC, world } from '../server/combat/world';

test('a turn that ends suffers what a spell of the database goes on doing', async () => {
  const effect = {
    name: 'Muro de fuego',
    when: 'end',
    save: null,
    damage: { dice: '1d8', damageTypeId: 'fire' },
    halfOnSuccess: false,
    conditionId: null,
    reach: { targetIds: [ARIA] },
    spares: [],
  };
  const admin = {
    from: () => ({
      select: () => ({ in: async () => ({ data: [{ token_id: ORC, effect }], error: null }) }),
    }),
  } as unknown as ServerLastingApi;
  const tokens = cast().map((token) =>
    token.id === ORC ? { ...token, conditions: [CONCENTRATING] } : token,
  );
  const w = world({ tokens, naturals: [20, 10, 4] });
  await w.start(GM, { campaignId: CAMPAIGN, requestKey: KEY, tokenIds: [ARIA, ORC] });
  const { roller } = w.dice;
  const { sha256 } = w.aiDeps;
  const { boards: store, combats, fighters } = w;
  const flow = composeTurnFlow(admin, { store, combats, fighters, roller, sha256 });
  const endTurn = createEndTurnHandler({
    roles: store,
    combats,
    flow,
    combatFor: () => srdCombat,
    sha256,
  });
  const turn = { campaignId: CAMPAIGN, requestKey: KEY2, round: 1, position: 1 };
  expect(await endTurn(GM, turn)).toStrictEqual({ ok: true, ended: false, round: 1, position: 2 });
  expect(w.token(ARIA).hpCurrent).toBe(6);
});
