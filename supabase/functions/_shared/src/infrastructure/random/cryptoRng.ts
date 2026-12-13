// Generated from src/infrastructure/random/cryptoRng.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { assertRngRange, type Rng, RngRangeError } from '../../domain/shared/Rng.ts';

const UINT32 = 2 ** 32;

/** `crypto.getRandomValues`, injected so the edge values can be tested. */
export type FillRandomValues = (array: Uint32Array<ArrayBuffer>) => unknown;

/**
 * An `Rng` over secure random 32 bit words. Words from the incomplete last block of the range are
 * thrown away and drawn again, so no value is more likely than another (a plain `%` would bias).
 */
export function cryptoRng(fillRandomValues: FillRandomValues): Rng {
  const word = new Uint32Array(1);
  return {
    nextInt(minInclusive, maxInclusive) {
      assertRngRange(minInclusive, maxInclusive);
      const size = maxInclusive - minInclusive + 1;
      if (size > UINT32) throw new RngRangeError(minInclusive, maxInclusive);
      const limit = Math.floor(UINT32 / size) * size;
      let value: number;
      do {
        fillRandomValues(word);
        value = word[0] as number;
      } while (value >= limit);
      return minInclusive + (value % size);
    },
  };
}
