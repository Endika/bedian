import { expect, test } from 'vitest';
import { PRICES } from '../../../src/domain/ai/CostLedger';
import { freePrices } from '../../../src/infrastructure/ai/freePrices';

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
