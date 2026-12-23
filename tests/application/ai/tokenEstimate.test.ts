import { describe, expect, test } from 'vitest';
import { estimateTokens } from '../../../src/application/ai/tokenEstimate';

describe('estimating tokens', () => {
  test('counts four characters to a token, rounded up', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('abcde')).toBe(2);
    expect(estimateTokens('a'.repeat(8))).toBe(2);
  });
});
