import { describe, expect, it } from 'vitest';
import { RngRangeError } from '../../../src/domain/shared/Rng';
import { seededRng } from '../../../src/domain/shared/seededRng';

describe('seededRng', () => {
  it('gives the well known sequence of mulberry32 for a seed', () => {
    const rng = seededRng(42);
    const unit = Array.from({ length: 3 }, () => rng.nextInt(0, 9_999_999) / 10_000_000);
    expect(unit.map((value) => Math.floor(value * 1000))).toEqual([601, 448, 852]);
  });

  it.each([[1, 4.5]])('refuses the range %s to %s', (min, max) => {
    const rng = seededRng(1);
    expect(() => rng.nextInt(min, max)).toThrow(RngRangeError);
    expect(() => rng.nextInt(min, max)).toThrow(`No whole number from ${min} to ${max}`);
  });

  it('names its error', () => {
    expect(new RngRangeError(2, 1).name).toBe('RngRangeError');
  });
});
