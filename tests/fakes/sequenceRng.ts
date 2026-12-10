import type { Rng } from '../../src/domain/shared/Rng';

/** An Rng that gives the numbers it was told, in order, and records the ranges asked for. */
export function sequenceRng(values: readonly number[]): Rng & {
  readonly asked: readonly (readonly [number, number])[];
} {
  const asked: [number, number][] = [];
  let position = 0;
  return {
    asked,
    nextInt(minInclusive, maxInclusive) {
      asked.push([minInclusive, maxInclusive]);
      const value = values[position] as number;
      position += 1;
      return value;
    },
  };
}
