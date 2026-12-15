// Generated from src/domain/shared/seededRng.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { assertRngRange, type Rng } from './Rng.ts';

const UINT32 = 2 ** 32;

/** A deterministic generator (mulberry32): the same seed always gives the same dice, for tests and replays. */
export function seededRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / UINT32;
  };
  return {
    nextInt(minInclusive, maxInclusive) {
      assertRngRange(minInclusive, maxInclusive);
      return minInclusive + Math.floor(next() * (maxInclusive - minInclusive + 1));
    },
  };
}
