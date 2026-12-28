import { describe, expect, test } from 'vitest';
import {
  createServerSpendReserver,
  createServerSpentReader,
  type ServerSpendApi,
  type ServerSpentApi,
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

    test.each([['a reservation that was not there to settle', { data: false }]])(
      'is unavailable with %s',
      async (_name, reply) => {
        const { reserver } = reserverApi(reply);
        expect(await reserver.settle('r1', call)).toStrictEqual({
          ok: false,
          error: 'unavailable',
        });
      },
    );
  });
});

describe('the reader of what was spent', () => {
  const readerApi = (reply: Reply) => {
    const calls: unknown[][] = [];
    const api = {
      rpc: async (fn: string, args: unknown) => {
        calls.push([fn, args]);
        return { data: null, error: null, ...reply };
      },
    } as unknown as ServerSpentApi;
    return { reader: createServerSpentReader(api), calls };
  };
  const FROM = new Date('2026-12-28T00:00:00.000Z');
  const TO = new Date('2026-12-29T00:00:00.000Z');

  test('asks ai_spent for the person and the window', async () => {
    const { reader, calls } = readerApi({ data: 700_000 });
    expect(await reader.between('u1', FROM, TO)).toBe(700_000);
    expect(calls).toStrictEqual([
      ['ai_spent', { p_user: 'u1', p_from: FROM.toISOString(), p_to: TO.toISOString() }],
    ]);
  });

  test('knows nothing when it fails', async () => {
    const { reader } = readerApi({ data: 5, error: { code: 'XX000' } });
    expect(await reader.between(null, FROM, TO)).toBeNull();
  });
});
