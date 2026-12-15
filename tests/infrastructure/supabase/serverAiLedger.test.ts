import { describe, expect, test } from 'vitest';
import {
  createServerAiLedger,
  createServerSpendReserver,
  type ServerAiLedgerApi,
  type ServerSpendApi,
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

describe('the spend reserver', () => {
  const limits = { dailyPerPersonMicrousd: 2_000_000, monthlyTotalMicrousd: 10_000_000 };
  const request = {
    userId: 'u1',
    campaignId: 'c1',
    estimateMicrousd: 100_000,
    limits,
  };

  function reserverApi(reply: Reply) {
    const calls: unknown[][] = [];
    const api = {
      rpc: (fn: string, args: unknown) => {
        calls.push([fn, args]);
        return Promise.resolve({ data: null, error: null, ...reply });
      },
    } as unknown as ServerSpendApi;
    return { reserver: createServerSpendReserver(api), calls };
  }

  describe('reserve', () => {
    test('asks ai_reserve for the estimate and the caps with the names of its arguments', async () => {
      const { reserver, calls } = reserverApi({ data: { id: 'r1' } });
      expect(await reserver.reserve(request)).toStrictEqual({ ok: true, id: 'r1' });
      expect(calls).toStrictEqual([
        [
          'ai_reserve',
          {
            p_user: 'u1',
            p_campaign: 'c1',
            p_estimate: 100_000,
            p_daily_cap: 2_000_000,
            p_monthly_cap: 10_000_000,
          },
        ],
      ]);
    });

    test('passes no campaign as null', async () => {
      const { reserver, calls } = reserverApi({ data: { id: 'r1' } });
      await reserver.reserve({ ...request, campaignId: null });
      expect(calls[0]?.[1]).toMatchObject({ p_campaign: null });
    });

    test.each(['daily', 'monthly'] as const)('says the %s cap when it refuses', async (scope) => {
      const { reserver } = reserverApi({ data: { refused: scope } });
      expect(await reserver.reserve(request)).toStrictEqual({
        ok: false,
        error: 'out_of_budget',
        scope,
      });
    });

    test.each([
      ['an error', { error: { code: '42501' }, data: { id: 'r1' } }],
      ['no data', { data: null }],
      ['text', { data: 'r1' }],
      ['a number', { data: 5 }],
      ['a list', { data: [{ id: 'r1' }] }],
      ['an empty object', { data: {} }],
      ['an id that is not text', { data: { id: 5 } }],
      ['a cap that is not one', { data: { refused: 'yearly' } }],
    ])('is unavailable with %s', async (_name, reply) => {
      const { reserver } = reserverApi(reply);
      expect(await reserver.reserve(request)).toStrictEqual({ ok: false, error: 'unavailable' });
    });
  });

  describe('settle', () => {
    const call = {
      userId: 'u1',
      campaignId: 'c1',
      role: 'tool' as const,
      model: 'm',
      inputTokens: 1,
      outputTokens: 2,
      cacheReadTokens: 3,
      cacheWriteTokens: 4,
      costMicrousd: 5,
      durationMs: 6,
    };

    test('asks ai_settle for the usage of the reservation with the names of its arguments', async () => {
      const { reserver, calls } = reserverApi({ data: true });
      expect(await reserver.settle('r1', call)).toStrictEqual({ ok: true });
      expect(calls).toStrictEqual([
        [
          'ai_settle',
          {
            p_id: 'r1',
            p_user: 'u1',
            p_model: 'm',
            p_input_tokens: 1,
            p_output_tokens: 2,
            p_cache_read_tokens: 3,
            p_cache_write_tokens: 4,
            p_cost_microusd: 5,
            p_duration_ms: 6,
          },
        ],
      ]);
    });

    test.each([
      ['an error', { error: { code: '23514' }, data: true }],
      ['a reservation that was not there to settle', { data: false }],
      ['no data', { data: null }],
    ])('is unavailable with %s', async (_name, reply) => {
      const { reserver } = reserverApi(reply);
      expect(await reserver.settle('r1', call)).toStrictEqual({ ok: false, error: 'unavailable' });
    });
  });
});
