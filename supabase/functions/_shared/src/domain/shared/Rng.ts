// Generated from src/domain/shared/Rng.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The source of the dice. The domain never reads a global random generator: the caller passes one. */
export interface Rng {
  /** A whole number from `minInclusive` to `maxInclusive`, each equally likely. */
  nextInt(minInclusive: number, maxInclusive: number): number;
}

export class RngRangeError extends Error {
  constructor(minInclusive: number, maxInclusive: number) {
    super(`No whole number from ${minInclusive} to ${maxInclusive}`);
    this.name = 'RngRangeError';
  }
}

export function assertRngRange(minInclusive: number, maxInclusive: number): void {
  if (
    !Number.isInteger(minInclusive) ||
    !Number.isInteger(maxInclusive) ||
    maxInclusive < minInclusive
  ) {
    throw new RngRangeError(minInclusive, maxInclusive);
  }
}
