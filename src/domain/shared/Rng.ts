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
