import { describe, expect, test } from 'vitest';
import { composeTraps } from '../../src/composition/boardTraps';
import type { ServerTrapApi } from '../../src/infrastructure/supabase/serverTrapStates';
import type { EffectDeps } from '../../src/server/combat/effectHandler';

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
});
