import { describe, expect, test } from 'vitest';
import {
  createServerLastingEffects,
  type ServerLastingApi,
} from '../../../src/infrastructure/supabase/serverLastingEffects';
import type { LastingEffect } from '../../../src/server/combat/lastingEffects';

const EFFECT: LastingEffect = {
  name: 'Telaraña',
  when: 'start',
  save: { abilityId: 'dex', dc: 13 },
  damage: null,
  halfOnSuccess: false,
  conditionId: 'restrained',
  reach: { aroundFeet: 10 },
  spares: [],
};

function setup(reply: { data: unknown; error: { code?: string } | null }) {
  const asked: unknown[][] = [];
  const answer = (...args: unknown[]) => {
    asked.push(args);
    return Promise.resolve(reply);
  };
  const api = {
    from: (table: string) => ({
      select: (columns: string) => ({
        in: (column: string, ids: unknown) => answer(table, columns, column, ids),
      }),
    }),
    rpc: answer,
  } as unknown as ServerLastingApi;
  return { store: createServerLastingEffects(api), asked };
}

describe('what the creatures keep up', () => {
  test('is read for the ones asked, without what cannot be read', async () => {
    const { store, asked } = setup({
      data: [
        { token_id: 't1', effect: EFFECT },
        { token_id: 't2', effect: { name: 'Otro' } },
      ],
      error: null,
    });
    expect(await store.of(['t1', 't2'])).toStrictEqual([{ casterId: 't1', effect: EFFECT }]);
    expect(asked).toStrictEqual([
      ['lasting_effects', 'token_id, effect', 'token_id', ['t1', 't2']],
    ]);
  });

  test('is kept, or says that its caster concentrates on nothing', async () => {
    const { store, asked } = setup({ data: true, error: null });
    expect(await store.keep({ casterId: 't1', effect: EFFECT })).toBe(true);
    expect(asked).toStrictEqual([['lasting_effect_keep', { p_token: 't1', p_effect: EFFECT }]]);
    const idle = setup({ data: false, error: null }).store;
    expect(await idle.keep({ casterId: 't1', effect: EFFECT })).toBe(false);
  });

  test.each([
    { data: null, error: null },
    { data: true, error: { code: 'x' } },
  ])('throws when the call fails: %o', async (reply) => {
    const { store } = setup(reply);
    await expect(store.of(['t1'])).rejects.toThrow('lasting effects call failed');
    await expect(store.keep({ casterId: 't1', effect: EFFECT })).rejects.toThrow(
      'lasting effects call failed',
    );
  });
});
