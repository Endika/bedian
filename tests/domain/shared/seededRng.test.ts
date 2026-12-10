import { describe, expect, it } from 'vitest';
import { RngRangeError } from '../../../src/domain/shared/Rng';
import { seededRng } from '../../../src/domain/shared/seededRng';

const draws = (seed: number, count: number, min = 0, max = 1_000_000): number[] => {
  const rng = seededRng(seed);
  return Array.from({ length: count }, () => rng.nextInt(min, max));
};

describe('seededRng', () => {
  it('gives the well known sequence of mulberry32 for a seed', () => {
    const rng = seededRng(42);
    const unit = Array.from({ length: 3 }, () => rng.nextInt(0, 9_999_999) / 10_000_000);
    expect(unit.map((value) => Math.floor(value * 1000))).toEqual([601, 448, 852]);
  });

  it('repeats the same dice for the same seed and differs for another', () => {
    expect(draws(7, 20, 1, 6)).toEqual(draws(7, 20, 1, 6));
    expect(draws(7, 20, 1, 6)).not.toEqual(draws(8, 20, 1, 6));
  });

  it('treats the seed as an unsigned 32 bit number', () => {
    expect(draws(-1, 5)).toEqual(draws(2 ** 32 - 1, 5));
    expect(draws(2 ** 32 + 5, 5)).toEqual(draws(5, 5));
  });

  it('stays inside the range and reaches both ends', () => {
    const faces = draws(1, 600, 1, 6);
    expect(Math.min(...faces)).toBe(1);
    expect(Math.max(...faces)).toBe(6);
    expect(draws(3, 50, 4, 4)).toEqual(Array.from({ length: 50 }, () => 4));
    expect(Math.min(...draws(9, 400, -3, -1))).toBe(-3);
    expect(Math.max(...draws(9, 400, -3, -1))).toBe(-1);
  });

  it('is fair enough: every face of a d6 comes up about a sixth of the time', () => {
    const faces = draws(2026, 6000, 1, 6);
    for (const face of [1, 2, 3, 4, 5, 6]) {
      const times = faces.filter((value) => value === face).length;
      expect(times).toBeGreaterThan(850);
      expect(times).toBeLessThan(1150);
    }
  });

  it.each([
    [3, 2],
    [1.5, 4],
    [1, 4.5],
    [Number.NaN, 4],
  ])('refuses the range %s to %s', (min, max) => {
    const rng = seededRng(1);
    expect(() => rng.nextInt(min, max)).toThrow(RngRangeError);
    expect(() => rng.nextInt(min, max)).toThrow(`No whole number from ${min} to ${max}`);
  });

  it('names its error', () => {
    expect(new RngRangeError(2, 1).name).toBe('RngRangeError');
  });
});
