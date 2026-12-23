import { describe, expect, it } from 'vitest';
import { RngRangeError } from '../../../src/domain/shared/Rng';
import { cryptoRng } from '../../../src/infrastructure/random/cryptoRng';

const feeding = (words: number[]) => {
  let position = 0;
  const calls: number[] = [];
  return {
    calls,
    fill(array: Uint32Array) {
      calls.push(array.length);
      array[0] = words[position] as number;
      position += 1;
    },
  };
};

describe('cryptoRng', () => {
  it('maps a word to the range by its remainder', () => {
    expect(cryptoRng(feeding([0]).fill).nextInt(1, 20)).toBe(1);
    expect(cryptoRng(feeding([19]).fill).nextInt(1, 20)).toBe(20);
    expect(cryptoRng(feeding([20]).fill).nextInt(1, 20)).toBe(1);
    expect(cryptoRng(feeding([7]).fill).nextInt(0, 9)).toBe(7);
    expect(cryptoRng(feeding([9]).fill).nextInt(-3, 3)).toBe(-1);
  });

  it('accepts the largest word of a d20 and rejects the smallest one above it', () => {
    // 2^32 = 214748364 * 20 + 16, so the last 16 words are the incomplete block.
    const accepted = feeding([4294967279]);
    expect(cryptoRng(accepted.fill).nextInt(1, 20)).toBe(20);
    expect(accepted.calls).toHaveLength(1);

    const rejected = feeding([4294967280, 3]);
    expect(cryptoRng(rejected.fill).nextInt(1, 20)).toBe(4);
    expect(rejected.calls).toHaveLength(2);
  });

  it('never rejects a power of two', () => {
    const source = feeding([0xffffffff]);
    expect(cryptoRng(source.fill).nextInt(1, 2)).toBe(2);
    expect(source.calls).toHaveLength(1);
  });

  it.each([
    [6, 1],
    [0, 2 ** 32],
  ])('refuses the range %d to %d', (min, max) => {
    const source = feeding([0]);
    expect(() => cryptoRng(source.fill).nextInt(min, max)).toThrow(RngRangeError);
    expect(source.calls).toHaveLength(0);
  });
});
