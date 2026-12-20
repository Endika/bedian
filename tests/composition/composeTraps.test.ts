import { describe, expect, test } from 'vitest';
import { composeTraps } from '../../src/composition/composeGm';
import type { ServerTrapApi } from '../../src/infrastructure/supabase/serverTrapStates';
import type { EffectDeps } from '../../src/server/combat/effectHandler';
import { fight } from '../server/combat/fight';
import { ARIA } from '../server/combat/world';

const api = {
  from: () => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({ data: { owner_id: 'u9', gm_mode: 'humano' }, error: null }),
      }),
    }),
  }),
} as unknown as ServerTrapApi;

describe('what a walk meets of the traps', () => {
  test('is signed by whoever the campaign names and carries the hash of the deployment', async () => {
    const sha256 = async () => 'h';
    const traps = composeTraps(api, { combats: {}, sha256 } as unknown as EffectDeps);
    expect(await traps.authorOf('c1')).toStrictEqual({ kind: 'person', userId: 'u9' });
    expect(traps.sha256).toBe(sha256);
  });

  test('has no effect for a campaign that cannot be found', async () => {
    const traps = composeTraps(api, {
      combats: { campaignOf: async () => null },
      sha256: async () => 'h',
    } as unknown as EffectDeps);
    expect(
      await traps.effect('c1', { kind: 'ai_gm' }, 'k', {
        kind: 'save',
        tokenId: 't1',
        label: 'Losa',
        abilityId: 'dex',
        dc: 10,
        damage: null,
        damageTypeId: null,
        halfOnSuccess: false,
        conditionId: null,
      }),
    ).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test('works the effect out as a combat does for whatever happens to a creature', async () => {
    const w = await fight();
    w.roll(3, 3);
    const traps = composeTraps(api, w.aiDeps);
    const reply = await traps.effect(
      w.boards.board.campaignId,
      { kind: 'ai_gm' },
      'f0000000-0000-4000-8000-0000000000aa',
      {
        kind: 'save',
        tokenId: ARIA,
        label: 'Losa',
        abilityId: 'dex',
        dc: 30,
        damage: '1d4',
        damageTypeId: 'bludgeoning',
        halfOnSuccess: false,
        conditionId: null,
      },
    );
    expect(reply.ok).toBe(true);
  });
});
