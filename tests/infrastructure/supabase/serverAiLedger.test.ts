import { describe, expect, test } from 'vitest';
import {
  createServerAiLedger,
  type ServerAiLedgerApi,
} from '../../../src/infrastructure/supabase/serverAiLedger';

type Reply = { data?: unknown; error?: { code?: string } | null };

function fakeApi(rpc: Reply = {}, insert: Reply = {}) {
  const calls: unknown[][] = [];
  const answer = (reply: Reply) => Promise.resolve({ data: null, error: null, ...reply });
  const api = {
    from: (table: string) => ({
      insert: (row: unknown) => {
        calls.push(['insert', table, row]);
        return answer(insert);
      },
    }),
    rpc: (fn: string, args: unknown) => {
      calls.push(['rpc', fn, args]);
      return answer(rpc);
    },
  } as unknown as ServerAiLedgerApi;
  return { api, calls };
}

const from = new Date('2026-12-13T00:00:00.000Z');
const to = new Date('2026-12-14T00:00:00.000Z');

describe('spent', () => {
  test('asks ai_spent for the window in ISO and returns the number', async () => {
    const { api, calls } = fakeApi({ data: 1234 });
    expect(await createServerAiLedger(api).spent('u1', from, to)).toEqual({
      ok: true,
      microusd: 1234,
    });
    expect(calls).toEqual([
      [
        'rpc',
        'ai_spent',
        { p_user: 'u1', p_from: '2026-12-13T00:00:00.000Z', p_to: '2026-12-14T00:00:00.000Z' },
      ],
    ]);
  });

  test('passes a null person through for the overall sum', async () => {
    const { api, calls } = fakeApi({ data: 0 });
    expect(await createServerAiLedger(api).spent(null, from, to)).toEqual({
      ok: true,
      microusd: 0,
    });
    expect(calls[0]?.[2]).toMatchObject({ p_user: null });
  });

  test('reads a bigint sent as a string', async () => {
    const { api } = fakeApi({ data: '5000000' });
    expect(await createServerAiLedger(api).spent('u1', from, to)).toEqual({
      ok: true,
      microusd: 5_000_000,
    });
  });

  test.each([
    ['an error', { error: { code: '42501' }, data: 1 }],
    ['no data', { data: null }],
    ['text', { data: 'lots' }],
    ['a fraction', { data: 1.5 }],
    ['a negative', { data: -1 }],
    ['an unsafe number', { data: 2 ** 60 }],
  ])('is unavailable with %s', async (_name, reply) => {
    const { api } = fakeApi(reply);
    expect(await createServerAiLedger(api).spent('u1', from, to)).toEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('insert', () => {
  const call = {
    userId: 'u1',
    campaignId: 'c1',
    role: 'gm' as const,
    model: 'm',
    inputTokens: 1,
    outputTokens: 2,
    cacheReadTokens: 3,
    cacheWriteTokens: 4,
    costMicrousd: 5,
    durationMs: 6,
  };

  test('writes the row with the column names of the table', async () => {
    const { api, calls } = fakeApi();
    expect(await createServerAiLedger(api).insert(call)).toEqual({ ok: true });
    expect(calls).toEqual([
      [
        'insert',
        'ai_calls',
        {
          user_id: 'u1',
          campaign_id: 'c1',
          role: 'gm',
          model: 'm',
          input_tokens: 1,
          output_tokens: 2,
          cache_read_tokens: 3,
          cache_write_tokens: 4,
          cost_microusd: 5,
          duration_ms: 6,
        },
      ],
    ]);
  });

  test('maps any error to unavailable', async () => {
    const { api } = fakeApi({}, { error: { code: '23514' } });
    expect(await createServerAiLedger(api).insert(call)).toEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});
