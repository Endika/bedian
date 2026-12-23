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

  test.each([['inputTokens', -1]])('refuses %s = %s', (field, value) => {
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
});
