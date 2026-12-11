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

  it('asks for one word per draw', () => {
    const source = feeding([5]);
    cryptoRng(source.fill).nextInt(1, 6);
    expect(source.calls).toStrictEqual([1]);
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

  it('rejects 0xFFFFFFFF on a d20 and asks again until a word fits', () => {
    const source = feeding([0xffffffff, 4294967290, 4294967280, 39]);
    expect(cryptoRng(source.fill).nextInt(1, 20)).toBe(20);
    expect(source.calls).toHaveLength(4);
  });

  it('rejects at the edge of a d6 too', () => {
    // 2^32 = 715827882 * 6 + 4
    expect(cryptoRng(feeding([4294967291]).fill).nextInt(1, 6)).toBe(6);
    const rejected = feeding([4294967292, 1]);
    expect(cryptoRng(rejected.fill).nextInt(1, 6)).toBe(2);
    expect(rejected.calls).toHaveLength(2);
  });

  it('never rejects a power of two', () => {
    const source = feeding([0xffffffff]);
    expect(cryptoRng(source.fill).nextInt(1, 2)).toBe(2);
    expect(source.calls).toHaveLength(1);
  });

  it('serves a single value without a bias to reject', () => {
    expect(cryptoRng(feeding([0xffffffff]).fill).nextInt(4, 4)).toBe(4);
  });

  it('covers the whole 32 bit range', () => {
    expect(cryptoRng(feeding([0xffffffff]).fill).nextInt(0, 2 ** 32 - 1)).toBe(0xffffffff);
  });

  it.each([
    [1.5, 6],
    [1, 6.5],
    [6, 1],
    [0, 2 ** 32],
  ])('refuses the range %d to %d', (min, max) => {
    const source = feeding([0]);
    expect(() => cryptoRng(source.fill).nextInt(min, max)).toThrow(RngRangeError);
    expect(source.calls).toHaveLength(0);
  });

  it('is unbiased over 100 000 d20 rolls from a deterministic byte generator', () => {
    let state = 0x9e3779b9;
    const fill = (array: Uint32Array) => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      let mixed = state ^ (state >>> 15);
      mixed = Math.imul(mixed, 0x2c1b3c6d) >>> 0;
      mixed ^= mixed >>> 12;
      array[0] = mixed >>> 0;
    };
    const rng = cryptoRng(fill);
    const rolls = 100_000;
    const counts = new Array<number>(20).fill(0);
    for (let i = 0; i < rolls; i++) {
      const face = rng.nextInt(1, 20);
      counts[face - 1] = (counts[face - 1] as number) + 1;
    }
    const expected = rolls / 20;
    const chiSquare = counts.reduce((total, seen) => total + (seen - expected) ** 2 / expected, 0);
    // 19 degrees of freedom: 43.82 is the 0.1 % critical value.
    expect(chiSquare).toBeLessThan(43.82);
    expect(Math.min(...counts)).toBeGreaterThan(0);
  });
});
