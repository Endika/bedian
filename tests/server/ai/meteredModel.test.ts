import { describe, expect, test } from 'vitest';
import { PRICES, type PriceTable } from '../../../src/domain/ai/CostLedger';
import { DEFAULT_LIMITS } from '../../../src/server/ai/budget';
import type { TextAnswer, TextModelPort, TextPrompt } from '../../../src/server/ai/dossierPorts';
import { createMeteredModel } from '../../../src/server/ai/meteredModel';
import type { SpendReserver } from '../../../src/server/ai/ports';
import { createFakeSpendReserver } from '../../fakes/fakeSpendReserver';

const WHO = { userId: 'user-1', campaignId: 'campaign-1' };
const PROMPT: TextPrompt = { system: 'S', user: 'U' };
const SONNET = 'eu.anthropic.claude-sonnet-4-6';
const USAGE = {
  inputTokens: 1000,
  outputTokens: 2000,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  model: SONNET,
};
const GOOD: TextAnswer = { ok: true, text: 'texto', usage: USAGE };
const ESTIMATE = 100_000;

function setup(
  options: {
    answer?: TextAnswer;
    dailySpent?: number;
    monthlySpent?: number;
    reserveFails?: boolean;
    settleFails?: boolean;
    prices?: PriceTable;
    estimate?: number;
  } = {},
) {
  const asked: TextPrompt[] = [];
  const logs: string[] = [];
  const reserver = createFakeSpendReserver(options);
  let tick = 0;
  const model: TextModelPort = {
    complete: async (request) => {
      asked.push(request);
      return options.answer ?? GOOD;
    },
  };
  const metered = createMeteredModel(
    {
      model,
      reserver,
      clock: { now: () => new Date(Date.UTC(2026, 11, 14, 10, 0, 0) + 1000 * tick++) },
      budget: DEFAULT_LIMITS,
      prices: options.prices ?? PRICES,
      log: (code) => logs.push(code),
      estimateMicrousd: options.estimate ?? ESTIMATE,
    },
    WHO,
  );
  return { metered, asked, reserver, logs };
}

describe('a call within the caps', () => {
  test('reaches the model with the prompt as it is and returns its answer', async () => {
    const { metered, asked, logs } = setup();
    expect(await metered.complete(PROMPT)).toStrictEqual(GOOD);
    expect(asked).toStrictEqual([PROMPT]);
    expect(logs).toStrictEqual([]);
  });

  test('is booked before the model is asked, as a tool of the person and the campaign', async () => {
    const booked: unknown[] = [];
    const reserver: SpendReserver = {
      reserve: async (request) => {
        booked.push(request);
        return { ok: true, id: 'r1' };
      },
      settle: async () => ({ ok: true }),
    };
    const asked: TextPrompt[] = [];
    const metered = createMeteredModel(
      {
        model: {
          complete: async (request) => {
            asked.push(request);
            expect(booked).toHaveLength(1);
            return GOOD;
          },
        },
        reserver,
        clock: { now: () => new Date() },
        budget: DEFAULT_LIMITS,
        log: () => {},
        estimateMicrousd: ESTIMATE,
      },
      WHO,
    );
    await metered.complete(PROMPT);
    expect(booked).toStrictEqual([
      {
        userId: 'user-1',
        campaignId: 'campaign-1',
        estimateMicrousd: ESTIMATE,
        limits: DEFAULT_LIMITS,
      },
    ]);
    expect(asked).toHaveLength(1);
  });

  test('is settled with its usage, priced by its model and timed', async () => {
    const { metered, reserver } = setup();
    await metered.complete(PROMPT);
    expect(reserver.bookings).toStrictEqual([
      {
        id: 'reservation-1',
        userId: 'user-1',
        campaignId: 'campaign-1',
        microusd: ESTIMATE,
        settled: {
          userId: 'user-1',
          campaignId: 'campaign-1',
          role: 'tool',
          model: SONNET,
          inputTokens: 1000,
          outputTokens: 2000,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          costMicrousd: 36_300,
          durationMs: 1000,
        },
      },
    ]);
  });

  test('is still answered when it could not be settled, and says so', async () => {
    const { metered, logs } = setup({ settleFails: true });
    expect(await metered.complete(PROMPT)).toStrictEqual(GOOD);
    expect(logs).toStrictEqual(['ledger_unavailable']);
  });

  test('is still answered when its model has no price, keeps its estimate, and says so', async () => {
    const { metered, logs, reserver } = setup({ prices: { ...PRICES, models: {} } });
    expect(await metered.complete(PROMPT)).toStrictEqual(GOOD);
    expect(logs).toStrictEqual(['ledger_unknown_model']);
    expect(reserver.bookings.map((b) => b.settled)).toStrictEqual([null]);
  });

  test('is allowed when the estimate takes the day exactly to its cap', async () => {
    const { metered } = setup({
      dailySpent: DEFAULT_LIMITS.dailyPerPersonMicrousd - ESTIMATE,
    });
    expect(await metered.complete(PROMPT)).toStrictEqual(GOOD);
  });
});

describe('a call over the caps', () => {
  test('is refused without reaching the model when the day would pass its cap with the estimate', async () => {
    const { metered, asked, reserver } = setup({
      dailySpent: DEFAULT_LIMITS.dailyPerPersonMicrousd - ESTIMATE + 1,
    });
    expect(await metered.complete(PROMPT)).toStrictEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'daily',
    });
    expect(asked).toStrictEqual([]);
    expect(reserver.bookings).toStrictEqual([]);
  });

  test('says it was the month when it was', async () => {
    const { metered, asked } = setup({
      monthlySpent: DEFAULT_LIMITS.monthlyTotalMicrousd - ESTIMATE + 1,
    });
    expect(await metered.complete(PROMPT)).toStrictEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'monthly',
    });
    expect(asked).toStrictEqual([]);
  });

  test('uses the estimate it was given', async () => {
    const { metered, asked } = setup({
      estimate: 500_000,
      dailySpent: DEFAULT_LIMITS.dailyPerPersonMicrousd - 500_000 + 1,
    });
    expect((await metered.complete(PROMPT)).ok).toBe(false);
    expect(asked).toStrictEqual([]);
  });

  test('is unavailable, and not made, when the spend cannot be booked', async () => {
    const { metered, asked } = setup({ reserveFails: true });
    expect(await metered.complete(PROMPT)).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(asked).toStrictEqual([]);
  });

  test('the second of two calls that together pass the cap is refused: the first is already booked', async () => {
    const { metered, asked } = setup({
      dailySpent: DEFAULT_LIMITS.dailyPerPersonMicrousd - ESTIMATE * 1.5,
      answer: { ok: false, error: 'timeout' },
    });
    expect((await metered.complete(PROMPT)).ok).toBe(false);
    expect(await metered.complete(PROMPT)).toStrictEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'daily',
    });
    expect(asked).toHaveLength(1);
  });
});

describe('a call the model fails', () => {
  test('is its error, and it keeps its estimate, as the money may have been spent', async () => {
    const { metered, reserver, logs } = setup({ answer: { ok: false, error: 'timeout' } });
    expect(await metered.complete(PROMPT)).toStrictEqual({ ok: false, error: 'timeout' });
    expect(reserver.bookings.map((b) => [b.microusd, b.settled])).toStrictEqual([[ESTIMATE, null]]);
    expect(logs).toStrictEqual([]);
  });
});
