import { describe, expect, test } from 'vitest';
import { homebrewContent } from '../../../src/domain/mechanics/homebrewAtTable';
import {
  createSupabaseHomebrew,
  type SupabaseHomebrewApi,
} from '../../../src/infrastructure/supabase/supabaseHomebrew';
import { homebrew as makeHomebrew } from '../../domain/character/homebrewFixtures';

const item = makeHomebrew();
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
        eq: (column: string, value: string) =>
          table === 'homebrew_grants'
            ? {
                order: (by: string, options: object) =>
                  answer(table, columns, column, value, by, options),
              }
            : answer(table, columns, column, value),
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

test('gives an item with the text that is accepted, and closes one', async () => {
  const { homebrew: api, asked } = adapter({ data: null });
  expect(await api.grant('c1', 'k1', item)).toStrictEqual({ ok: true, value: null });
  expect(await api.close('g1')).toStrictEqual({ ok: true, value: null });
  expect(asked).toStrictEqual([
    [
      'homebrew_grant',
      { p_campaign: 'c1', p_character: 'k1', p_item: item, p_content: homebrewContent(item) },
    ],
    ['homebrew_grant_close', { p_grant: 'g1' }],
  ]);
});

test('reads what waits for a character, the oldest first, without what no sheet could hold', async () => {
  const { homebrew: api, asked } = adapter({
    data: [
      { id: 'g1', item },
      { id: 'g2', item: { id: 'h2', name: 'Rota' } },
    ],
  });
  expect(await api.waiting('k1')).toStrictEqual({
    ok: true,
    value: [{ id: 'g1', item }],
  });
  expect(asked).toStrictEqual([
    ['homebrew_grants', 'id, item', 'character_id', 'k1', 'created_at', { ascending: true }],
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
    expect(await homebrew.waiting('k1')).toStrictEqual({ ok: false, error: expected });
    expect(await homebrew.close('g1')).toStrictEqual({ ok: false, error: expected });
    expect(await homebrew.grant('c1', 'k1', item)).toStrictEqual({ ok: false, error: expected });
  });

  test('no list at all is unknown', async () => {
    const { homebrew } = adapter({ data: null });
    expect(await homebrew.list('c1')).toStrictEqual({ ok: false, error: 'unknown' });
    expect(await homebrew.waiting('k1')).toStrictEqual({ ok: false, error: 'unknown' });
  });
});
