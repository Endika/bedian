import { describe, expect, test } from 'vitest';
import {
  costOf,
  type ModelPrice,
  PRICES,
  type PriceTable,
} from '../../../src/domain/ai/CostLedger';

const usage = (over: Partial<Parameters<typeof costOf>[0]> = {}) => ({
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  ...over,
});

const table = (price: Partial<ModelPrice> = {}): PriceTable => ({
  takenOn: '2026-01-01',
  source: 'test',
  models: {
    m: {
      input: 1_000_000,
      output: 2_000_000,
      cacheRead: 300_000,
      cacheWrite: 400_000,
      ...price,
    },
  },
});

describe('the price table', () => {
  test('records where and when the figures were read', () => {
    expect(PRICES.takenOn).toBe('2026-12-13');
    expect(PRICES.source).toBe('AWS Bedrock price list, eu-south-2');
  });

  test('prices Haiku 4.5 and Sonnet 4.6 in micro-USD per million tokens', () => {
    expect(PRICES.models['eu.anthropic.claude-haiku-4-5-20251001-v1:0']).toEqual({
      input: 1_100_000,
      output: 5_500_000,
      cacheRead: 110_000,
      cacheWrite: 1_375_000,
    });
    expect(PRICES.models['eu.anthropic.claude-sonnet-4-6']).toEqual({
      input: 3_300_000,
      output: 16_500_000,
      cacheRead: 330_000,
      cacheWrite: 4_125_000,
    });
  });
});

describe('costOf', () => {
  test('prices each kind of token at its own rate', () => {
    expect(costOf(usage({ inputTokens: 1_000_000 }), 'm', table())).toEqual({
      ok: true,
      microusd: 1_000_000,
    });
    expect(costOf(usage({ outputTokens: 1_000_000 }), 'm', table())).toEqual({
      ok: true,
      microusd: 2_000_000,
    });
    expect(costOf(usage({ cacheReadTokens: 1_000_000 }), 'm', table())).toEqual({
      ok: true,
      microusd: 300_000,
    });
    expect(costOf(usage({ cacheWriteTokens: 1_000_000 }), 'm', table())).toEqual({
      ok: true,
      microusd: 400_000,
    });
  });

  test('adds the four kinds', () => {
    const all = usage({
      inputTokens: 1000,
      outputTokens: 2000,
      cacheReadTokens: 3000,
      cacheWriteTokens: 4000,
    });
    // 1000*1 + 2000*2 + 3000*0.3 + 4000*0.4 = 1000 + 4000 + 900 + 1600
    expect(costOf(all, 'm', table())).toEqual({ ok: true, microusd: 7500 });
  });

  test('a call without tokens is free', () => {
    expect(costOf(usage(), 'm', table())).toEqual({ ok: true, microusd: 0 });
  });

  test('rounds the total up once, not each part', () => {
    const low = table({ input: 1, output: 1, cacheRead: 1, cacheWrite: 1 });
    // 4 parts of 0.3 micro-USD each: 1.2 in total rounds to 2, rounding each part up would give 4
    const parts = usage({
      inputTokens: 300_000,
      outputTokens: 300_000,
      cacheReadTokens: 300_000,
      cacheWriteTokens: 300_000,
    });
    expect(costOf(parts, 'm', low)).toEqual({ ok: true, microusd: 2 });
  });

  test('one token costs at least one micro-USD', () => {
    expect(costOf(usage({ inputTokens: 1 }), 'm', table())).toEqual({ ok: true, microusd: 1 });
    const cheap = table({ input: 1, output: 1, cacheRead: 1, cacheWrite: 1 });
    expect(costOf(usage({ inputTokens: 1 }), 'm', cheap)).toEqual({ ok: true, microusd: 1 });
  });

  test('an exact multiple is not rounded up', () => {
    expect(costOf(usage({ inputTokens: 2 }), 'm', table())).toEqual({ ok: true, microusd: 2 });
  });

  test('refuses a model without a price', () => {
    expect(costOf(usage({ inputTokens: 1 }), 'other', table())).toEqual({
      ok: false,
      error: 'unknown_model',
    });
  });

  test('does not take inherited names for models', () => {
    expect(costOf(usage(), 'toString', table())).toEqual({ ok: false, error: 'unknown_model' });
    expect(costOf(usage(), '__proto__', table())).toEqual({ ok: false, error: 'unknown_model' });
  });

  test('uses the built-in table by default', () => {
    expect(costOf(usage({ inputTokens: 1_000_000 }), 'eu.anthropic.claude-sonnet-4-6')).toEqual({
      ok: true,
      microusd: 3_300_000,
    });
  });

  test.each([
    ['inputTokens', -1],
    ['outputTokens', 1.5],
    ['cacheReadTokens', Number.NaN],
    ['cacheWriteTokens', Number.POSITIVE_INFINITY],
  ])('refuses %s = %s', (field, value) => {
    expect(costOf(usage({ [field]: value }), 'm', table())).toEqual({
      ok: false,
      error: 'invalid_usage',
    });
  });

  test('refuses a total that cannot be held exactly', () => {
    expect(costOf(usage({ inputTokens: Number.MAX_SAFE_INTEGER }), 'm', table())).toEqual({
      ok: false,
      error: 'invalid_usage',
    });
  });

  test('accepts the largest total that is held exactly', () => {
    const one = table({ input: 1, output: 0, cacheRead: 0, cacheWrite: 0 });
    expect(costOf(usage({ inputTokens: Number.MAX_SAFE_INTEGER }), 'm', one)).toEqual({
      ok: true,
      microusd: Math.ceil(Number.MAX_SAFE_INTEGER / 1_000_000),
    });
  });
});
