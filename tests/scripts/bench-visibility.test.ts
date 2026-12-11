import { describe, expect, it, vi } from 'vitest';
import { bench, main, percentile, summarize } from '../../scripts/bench-visibility.mjs';

describe('percentile', () => {
  it('takes the nearest rank', () => {
    const sorted = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentile(sorted, 0.5)).toBe(5);
    expect(percentile(sorted, 0.95)).toBe(10);
    expect(percentile(sorted, 0.9)).toBe(9);
    expect(percentile([7], 0.5)).toBe(7);
    expect(percentile([7], 0.95)).toBe(7);
  });
});

describe('summarize', () => {
  it('sorts the samples and leaves them alone', () => {
    const samples = [9, 1, 5, 3, 7];
    expect(summarize(samples)).toEqual({ p50: 5, p95: 9 });
    expect(samples).toEqual([9, 1, 5, 3, 7]);
  });
});

describe('bench', () => {
  it('runs once to warm up and then as many times as asked, timing each run', () => {
    const run = vi.fn();
    const ticks = [0, 4, 10, 12, 20, 30];
    let next = 0;
    const result = bench(run, 3, () => ticks[next++] as number);
    expect(run).toHaveBeenCalledTimes(4);
    expect(result).toEqual({ p50: 4, p95: 10 });
  });
});

describe('main', () => {
  it('prints the label and the percentiles with their units, and returns them', () => {
    const log = vi.fn();
    const run = vi.fn();
    const result = main(run, '10x10, no lights', 20, log);
    expect(run).toHaveBeenCalledTimes(21);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]?.[0]).toMatch(
      /^computeVisibility, 10x10, no lights: p50 \d+\.\d{2} ms, p95 \d+\.\d{2} ms \(20 runs\)$/,
    );
    expect(Object.keys(result)).toEqual(['p50', 'p95']);
  });

  it('measures 200 runs unless told otherwise', () => {
    const run = vi.fn();
    main(run, 'x', undefined, () => undefined);
    expect(run).toHaveBeenCalledTimes(201);
  });
});
