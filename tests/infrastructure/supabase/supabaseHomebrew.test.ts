import { describe, expect, test } from 'vitest';
import {
  createSupabaseHomebrew,
  type SupabaseHomebrewApi,
} from '../../../src/infrastructure/supabase/supabaseHomebrew';

const ruling = { characterId: 'k1', itemId: 'h1', content: 'x', verdict: 'accepted' } as const;
const row = { character_id: 'k1', item_id: 'h1', content: 'x', verdict: 'accepted' } as const;

function adapter({ data = [row] as unknown, error = null as unknown } = {}) {
  const asked: unknown[] = [];
  const answer = async (...args: unknown[]) => {
    asked.push(args);
    if (error instanceof TypeError) throw error;
    return { data, error };
  };
  const api = {
    from: (table: string) => ({
      select: (columns: string) => ({
        eq: (column: string, value: string) => answer(table, columns, column, value),
      }),
    }),
    rpc: answer,
  } as unknown as SupabaseHomebrewApi;
  return { homebrew: createSupabaseHomebrew(api), asked };
}

test('lists the decisions of the table', async () => {
  const { homebrew, asked } = adapter();
  expect(await homebrew.list('c1')).toStrictEqual({ ok: true, value: [ruling] });
  expect(asked).toStrictEqual([
    ['homebrew_rulings', 'character_id, item_id, content, verdict', 'campaign_id', 'c1'],
  ]);
});

test('sends a decision whole', async () => {
  const { homebrew, asked } = adapter({ data: null });
  expect(await homebrew.rule('c1', ruling)).toStrictEqual({ ok: true, value: null });
  expect(asked).toStrictEqual([
    [
      'homebrew_rule',
      {
        p_campaign: 'c1',
        p_character: 'k1',
        p_item: 'h1',
        p_content: 'x',
        p_verdict: 'accepted',
      },
    ],
  ]);
});

describe('what goes wrong', () => {
  test.each([
    [{ code: '42501' }, 'forbidden'],
    [{ code: '22023' }, 'invalid'],
    [new TypeError('Failed to fetch'), 'network'],
    [{ code: 'XX000' }, 'unknown'],
  ])('%j is %s', async (error, expected) => {
    const { homebrew } = adapter({ error });
    expect(await homebrew.list('c1')).toStrictEqual({ ok: false, error: expected });
    expect(await homebrew.rule('c1', ruling)).toStrictEqual({ ok: false, error: expected });
  });

  test('no list at all is unknown', async () => {
    expect(await adapter({ data: null }).homebrew.list('c1')).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});
