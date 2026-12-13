import { expect, test } from 'vitest';
import { costOf, PRICES } from '../../../src/domain/ai/CostLedger';
import { freePrices } from '../../../src/infrastructure/ai/freePrices';

const usage = { inputTokens: 1000, outputTokens: 500, cacheReadTokens: 7, cacheWriteTokens: 3 };

test('prices every model it is given at nothing, and no other', () => {
  const table = freePrices(['claude-code', 'ollama:qwen3']);
  expect(Object.keys(table.models)).toStrictEqual(['claude-code', 'ollama:qwen3']);
  expect(costOf(usage, 'claude-code', table)).toStrictEqual({ ok: true, microusd: 0 });
  expect(costOf(usage, 'ollama:qwen3', table)).toStrictEqual({ ok: true, microusd: 0 });
  expect(costOf(usage, 'eu.anthropic.claude-sonnet-4-6', table)).toStrictEqual({
    ok: false,
    error: 'unknown_model',
  });
});

test('says where the prices come from', () => {
  expect(freePrices([])).toStrictEqual({
    takenOn: '2026-12-13',
    source: 'local models, free',
    models: {},
  });
});

test('are not in the production price list', () => {
  expect(Object.keys(PRICES.models)).not.toContain('claude-code');
});
