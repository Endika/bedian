// Generated from src/domain/ai/CostLedger.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type TokenUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
};

/** Micro-USD (1 USD = 1 000 000) per million tokens of each kind. */
export type ModelPrice = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
};

export type PriceTable = {
  takenOn: string;
  source: string;
  models: Readonly<Record<string, ModelPrice>>;
};

/**
 * Bedrock EU cross-region inference profiles, in USD; `cacheWrite` is the five-minute cache write.
 */
export const PRICES: PriceTable = {
  takenOn: '2026-12-13',
  source: 'AWS Bedrock price list, eu-south-2',
  models: {
    'eu.anthropic.claude-haiku-4-5-20251001-v1:0': {
      input: 1_100_000,
      output: 5_500_000,
      cacheRead: 110_000,
      cacheWrite: 1_375_000,
    },
    'eu.anthropic.claude-sonnet-4-6': {
      input: 3_300_000,
      output: 16_500_000,
      cacheRead: 330_000,
      cacheWrite: 4_125_000,
    },
  },
};

export type CostResult =
  { ok: true; microusd: number } | { ok: false; error: 'unknown_model' | 'invalid_usage' };

const TOKENS_PER_PRICE_UNIT = 1_000_000;

function isCount(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

/**
 * Rounded up once so the estimate never falls short; an unpriced model is refused, never priced as
 * free.
 */
export function costOf(usage: TokenUsage, model: string, table: PriceTable = PRICES): CostResult {
  if (!Object.hasOwn(table.models, model)) return { ok: false, error: 'unknown_model' };
  const price = table.models[model] as ModelPrice;
  const parts: [number, number][] = [
    [usage.inputTokens, price.input],
    [usage.outputTokens, price.output],
    [usage.cacheReadTokens, price.cacheRead],
    [usage.cacheWriteTokens, price.cacheWrite],
  ];
  if (!parts.every(([tokens]) => isCount(tokens))) return { ok: false, error: 'invalid_usage' };
  const scaled = parts.reduce((sum, [tokens, perMillion]) => sum + tokens * perMillion, 0);
  if (!Number.isSafeInteger(scaled)) return { ok: false, error: 'invalid_usage' };
  return { ok: true, microusd: Math.ceil(scaled / TOKENS_PER_PRICE_UNIT) };
}
