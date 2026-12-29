import { describe, expect, test } from 'vitest';
import { DEFAULT_LIMITS } from '../../../src/server/ai/budget';

describe('the default limits', () => {
  test('are 6 USD a day per person and 10 USD a month overall', () => {
    expect(DEFAULT_LIMITS).toEqual({
      dailyPerPersonMicrousd: 6_000_000,
      monthlyTotalMicrousd: 10_000_000,
    });
  });
});
