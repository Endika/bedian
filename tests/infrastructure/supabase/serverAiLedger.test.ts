import { describe, expect, test } from 'vitest';
import {
  createServerSpendReserver,
  type ServerSpendApi,
} from '../../../src/infrastructure/supabase/serverAiLedger';

type Reply = { data?: unknown; error?: { code?: string } | null };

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
      role: 'companion' as const,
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
            p_role: 'companion',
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
