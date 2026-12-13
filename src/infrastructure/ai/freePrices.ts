import type { ModelPrice, PriceTable } from '../../domain/ai/CostLedger';

const FREE: ModelPrice = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

/** A price list where the given models cost nothing: the ones that run on the developer's own machine. */
export const freePrices = (models: readonly string[]): PriceTable => ({
  takenOn: '2026-12-13',
  source: 'local models, free',
  models: Object.fromEntries(models.map((model) => [model, FREE])),
});
