import { describe, expect, test } from 'vitest';
import {
  createServerConcentrations,
  type ServerConcentrationApi,
} from '../../../src/infrastructure/supabase/serverConcentrations';

type Reply = { data: unknown; error: { code?: string } | null };

function setup(reply: Reply) {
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
      delete: () => ({ eq: (column: string, id: string) => answer(table, 'delete', column, id) }),
    }),
    rpc: answer,
  } as unknown as ServerConcentrationApi;
  return { store: createServerConcentrations(api), asked };
}

const TEST = {
  campaignId: 'c1',
  requestKey: 'key',
  tokenId: 't1',
  kept: false,
  events: [{ actor: { kind: 'ai_gm' }, kind: 'combat_roll', visibility: 'all', body: { a: 1 } }],
} as const;

describe('what the characters concentrate on', () => {
  test('is read for the ones asked', async () => {
    const { store, asked } = setup({
      data: [{ character_id: 'k1', spell_id: 'web', level: 2 }],
      error: null,
    });
    expect(await store.of(['k1', 'k2'])).toStrictEqual([
      { characterId: 'k1', spellId: 'web', level: 2 },
    ]);
    expect(asked).toStrictEqual([
      ['character_concentration', 'character_id, spell_id, level', 'character_id', ['k1', 'k2']],
    ]);
  });

  test('ends for one', async () => {
    const { store, asked } = setup({ data: null, error: null });
    await store.end('k1');
    expect(asked).toStrictEqual([['character_concentration', 'delete', 'character_id', 'k1']]);
  });

  test('is dropped by the creature of a token', async () => {
    const { store, asked } = setup({ data: null, error: null });
    await store.drop('t1');
    expect(asked).toStrictEqual([['concentration_drop', { p_token: 't1' }]]);
  });

  test('is tested with the lines of the save', async () => {
    const { store, asked } = setup({ data: null, error: null });
    await store.tested(TEST);
    expect(asked).toStrictEqual([
      [
        'concentration_saved',
        {
          p_campaign: 'c1',
          p_request_key: 'key',
          p_token: 't1',
          p_kept: false,
          p_events: [expect.objectContaining({ actor_kind: 'ai_gm', body: { a: 1 } })],
        },
      ],
    ]);
  });

  test('fails when the database does', async () => {
    const { store } = setup({ data: null, error: { code: 'x' } });
    const failure = 'concentration call failed';
    await expect(store.of(['k1'])).rejects.toThrow(failure);
    await expect(store.end('k1')).rejects.toThrow(failure);
    await expect(store.drop('t1')).rejects.toThrow(failure);
    await expect(store.tested(TEST)).rejects.toThrow(failure);
    await expect(setup({ data: null, error: null }).store.of(['k1'])).rejects.toThrow(failure);
  });
});
