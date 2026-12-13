import { describe, expect, test } from 'vitest';
import { estimateTokens, newestThatFit } from '../../../src/application/ai/tokenEstimate';

describe('estimating tokens', () => {
  test('counts four characters to a token, rounded up', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('abcde')).toBe(2);
    expect(estimateTokens('a'.repeat(8))).toBe(2);
  });

  test('keeps the newest items that fit, exactly at the limit and one under', () => {
    const render = (kept: readonly string[]): string => kept.join('');
    const items = ['aaaa', 'bbbb', 'cccc'];
    expect(newestThatFit(items, render, 3)).toStrictEqual(items);
    expect(newestThatFit(items, render, 2)).toStrictEqual(['bbbb', 'cccc']);
    expect(newestThatFit(items, render, 1)).toStrictEqual(['cccc']);
    expect(newestThatFit(items, render, 0)).toStrictEqual([]);
    expect(newestThatFit([], render, 5)).toStrictEqual([]);
  });
});
