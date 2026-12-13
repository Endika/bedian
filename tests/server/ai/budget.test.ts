import { describe, expect, test } from 'vitest';
import type { PriceTable } from '../../../src/domain/ai/CostLedger';
import {
  type BudgetLimits,
  checkBudget,
  DEFAULT_LIMITS,
  recordCall,
  utcDay,
  utcMonth,
} from '../../../src/server/ai/budget';
import type { AiLedgerStore, NewAiCall, SpentResult } from '../../../src/server/ai/ports';

const ALICE = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const LIMITS: BudgetLimits = { dailyPerPersonMicrousd: 1000, monthlyTotalMicrousd: 5000 };

type Spend = { daily?: SpentResult; monthly?: SpentResult };

function setup(at: string, spend: Spend = {}, insert: 'ok' | 'fail' = 'ok') {
  const queries: { userId: string | null; from: string; to: string }[] = [];
  const inserted: NewAiCall[] = [];
  const store: AiLedgerStore = {
    async spent(userId, from, to) {
      queries.push({ userId, from: from.toISOString(), to: to.toISOString() });
      const answer = userId === null ? spend.monthly : spend.daily;
      return answer ?? { ok: true, microusd: 0 };
    },
    async insert(call) {
      inserted.push(call);
      return insert === 'ok' ? { ok: true } : { ok: false, error: 'unavailable' };
    },
  };
  const deps = { store, clock: { now: () => new Date(at) }, limits: LIMITS };
  return { deps, store, queries, inserted };
}

const daily = (microusd: number): Spend => ({ daily: { ok: true, microusd } });
const monthly = (microusd: number): Spend => ({ monthly: { ok: true, microusd } });

describe('the UTC periods', () => {
  test('a day is midnight to midnight UTC, the end excluded', () => {
    const { from, to } = utcDay(new Date('2026-12-13T15:30:00.123Z'));
    expect(from.toISOString()).toBe('2026-12-13T00:00:00.000Z');
    expect(to.toISOString()).toBe('2026-12-14T00:00:00.000Z');
  });

  test('exactly midnight belongs to the new day', () => {
    expect(utcDay(new Date('2026-12-14T00:00:00.000Z')).from.toISOString()).toBe(
      '2026-12-14T00:00:00.000Z',
    );
  });

  test('one millisecond before midnight is still the old day', () => {
    const { from, to } = utcDay(new Date('2026-12-13T23:59:59.999Z'));
    expect(from.toISOString()).toBe('2026-12-13T00:00:00.000Z');
    expect(to.toISOString()).toBe('2026-12-14T00:00:00.000Z');
  });

  test('a day rolls over the end of a month and of a year', () => {
    expect(utcDay(new Date('2026-12-31T10:00:00Z')).to.toISOString()).toBe(
      '2027-01-01T00:00:00.000Z',
    );
    expect(utcDay(new Date('2028-02-28T10:00:00Z')).to.toISOString()).toBe(
      '2028-02-29T00:00:00.000Z',
    );
  });

  test('the day follows UTC, not the local time zone', () => {
    // 01:30 in Madrid (UTC+1) on the 14th is still the 13th in UTC
    expect(utcDay(new Date('2026-12-14T00:30:00+01:00')).from.toISOString()).toBe(
      '2026-12-13T00:00:00.000Z',
    );
  });

  test('a month starts on the 1st at midnight UTC and ends on the next 1st', () => {
    const { from, to } = utcMonth(new Date('2026-12-13T15:30:00Z'));
    expect(from.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(to.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  test('the first and last instants of a month', () => {
    expect(utcMonth(new Date('2026-11-01T00:00:00.000Z')).from.toISOString()).toBe(
      '2026-11-01T00:00:00.000Z',
    );
    expect(utcMonth(new Date('2026-10-31T23:59:59.999Z')).to.toISOString()).toBe(
      '2026-11-01T00:00:00.000Z',
    );
  });
});

describe('the default limits', () => {
  test('are 2 USD a day per person and 10 USD a month overall', () => {
    expect(DEFAULT_LIMITS).toEqual({
      dailyPerPersonMicrousd: 2_000_000,
      monthlyTotalMicrousd: 10_000_000,
    });
  });
});

describe('checkBudget', () => {
  test('allows a call on an empty day', async () => {
    const { deps } = setup('2026-12-13T10:00:00Z');
    expect(await checkBudget(deps, ALICE, 10)).toEqual({ ok: true });
  });

  test('asks for the spend of the person over their UTC day and of everybody over the month', async () => {
    const { deps, queries } = setup('2026-12-13T10:00:00Z');
    await checkBudget(deps, ALICE, 10);
    expect(queries).toEqual([
      { userId: ALICE, from: '2026-12-13T00:00:00.000Z', to: '2026-12-14T00:00:00.000Z' },
      { userId: null, from: '2026-12-01T00:00:00.000Z', to: '2027-01-01T00:00:00.000Z' },
    ]);
  });

  test('allows reaching the daily cap exactly', async () => {
    const { deps } = setup('2026-12-13T10:00:00Z', daily(900));
    expect(await checkBudget(deps, ALICE, 100)).toEqual({ ok: true });
  });

  test('refuses one micro-USD over the daily cap', async () => {
    const { deps } = setup('2026-12-13T10:00:00Z', daily(900));
    expect(await checkBudget(deps, ALICE, 101)).toEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'daily',
    });
  });

  test('with the cap already reached even a free estimate passes but any cost does not', async () => {
    const { deps } = setup('2026-12-13T10:00:00Z', daily(1000));
    expect(await checkBudget(deps, ALICE, 0)).toEqual({ ok: true });
    expect(await checkBudget(deps, ALICE, 1)).toEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'daily',
    });
  });

  test('allows reaching the monthly cap exactly', async () => {
    const { deps } = setup('2026-12-13T10:00:00Z', monthly(4900));
    expect(await checkBudget(deps, ALICE, 100)).toEqual({ ok: true });
  });

  test('refuses one micro-USD over the monthly cap', async () => {
    const { deps } = setup('2026-12-13T10:00:00Z', monthly(4900));
    expect(await checkBudget(deps, ALICE, 101)).toEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'monthly',
    });
  });

  test('the daily cap is reported first when both are exceeded, without reading the month', async () => {
    const { deps, queries } = setup('2026-12-13T10:00:00Z', { ...daily(1000), ...monthly(5000) });
    expect(await checkBudget(deps, ALICE, 1)).toEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'daily',
    });
    expect(queries).toHaveLength(1);
  });

  test('is unavailable when the day cannot be read, and does not read the month', async () => {
    const { deps, queries } = setup('2026-12-13T10:00:00Z', {
      daily: { ok: false, error: 'unavailable' },
    });
    expect(await checkBudget(deps, ALICE, 1)).toEqual({ ok: false, error: 'unavailable' });
    expect(queries).toHaveLength(1);
  });

  test('is unavailable when the month cannot be read', async () => {
    const { deps } = setup('2026-12-13T10:00:00Z', {
      monthly: { ok: false, error: 'unavailable' },
    });
    expect(await checkBudget(deps, ALICE, 1)).toEqual({ ok: false, error: 'unavailable' });
  });

  test.each([-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects the estimate %s',
    async (estimate) => {
      const { deps, queries } = setup('2026-12-13T10:00:00Z');
      await expect(checkBudget(deps, ALICE, estimate)).rejects.toThrow(RangeError);
      expect(queries).toHaveLength(0);
    },
  );

  test('the same spend passes just before midnight UTC and the new day starts from the new window', async () => {
    const before = setup('2026-12-13T23:59:59.999Z', daily(1000));
    await checkBudget(before.deps, ALICE, 0);
    expect(before.queries[0]?.from).toBe('2026-12-13T00:00:00.000Z');
    const after = setup('2026-12-14T00:00:00.000Z');
    await checkBudget(after.deps, ALICE, 0);
    expect(after.queries[0]?.from).toBe('2026-12-14T00:00:00.000Z');
  });
});

const usage = { inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
const call = (over: Partial<Parameters<typeof recordCall>[1]> = {}) => ({
  userId: ALICE,
  campaignId: 'a0000000-0000-0000-0000-000000000001',
  role: 'gm' as const,
  model: 'm',
  usage,
  durationMs: 850,
  ...over,
});
const prices = (): PriceTable => ({
  takenOn: '2026-01-01',
  source: 'test',
  models: { m: { input: 2_000_000, output: 1, cacheRead: 1, cacheWrite: 1 } },
});

describe('recordCall', () => {
  test('stores the call priced by its model and returns the cost', async () => {
    const { store, inserted } = setup('2026-12-13T10:00:00Z');
    expect(await recordCall(store, call(), prices())).toEqual({
      ok: true,
      costMicrousd: 2_000_000,
    });
    expect(inserted).toEqual([
      {
        userId: ALICE,
        campaignId: 'a0000000-0000-0000-0000-000000000001',
        role: 'gm',
        model: 'm',
        inputTokens: 1_000_000,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        costMicrousd: 2_000_000,
        durationMs: 850,
      },
    ]);
  });

  test('keeps the four token counts apart', async () => {
    const { store, inserted } = setup('2026-12-13T10:00:00Z');
    await recordCall(
      store,
      call({ usage: { inputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4 } }),
      prices(),
    );
    expect(inserted[0]).toMatchObject({
      inputTokens: 1,
      outputTokens: 2,
      cacheReadTokens: 3,
      cacheWriteTokens: 4,
    });
  });

  test('a call outside a campaign has no campaign', async () => {
    const { store, inserted } = setup('2026-12-13T10:00:00Z');
    await recordCall(store, call({ campaignId: null, role: 'tool' }), prices());
    expect(inserted[0]).toMatchObject({ campaignId: null, role: 'tool' });
  });

  test('uses the built-in prices by default', async () => {
    const { store, inserted } = setup('2026-12-13T10:00:00Z');
    const result = await recordCall(
      store,
      call({ model: 'eu.anthropic.claude-haiku-4-5-20251001-v1:0' }),
    );
    expect(result).toEqual({ ok: true, costMicrousd: 1_100_000 });
    expect(inserted).toHaveLength(1);
  });

  test('refuses an unknown model without storing anything', async () => {
    const { store, inserted } = setup('2026-12-13T10:00:00Z');
    expect(await recordCall(store, call({ model: 'other' }), prices())).toEqual({
      ok: false,
      error: 'unknown_model',
    });
    expect(inserted).toHaveLength(0);
  });

  test('refuses an invalid usage without storing anything', async () => {
    const { store, inserted } = setup('2026-12-13T10:00:00Z');
    const bad = { ...usage, inputTokens: -1 };
    expect(await recordCall(store, call({ usage: bad }), prices())).toEqual({
      ok: false,
      error: 'invalid_usage',
    });
    expect(inserted).toHaveLength(0);
  });

  test('reports a failed write instead of swallowing it', async () => {
    const { store } = setup('2026-12-13T10:00:00Z', {}, 'fail');
    expect(await recordCall(store, call(), prices())).toEqual({ ok: false, error: 'unavailable' });
  });
});
