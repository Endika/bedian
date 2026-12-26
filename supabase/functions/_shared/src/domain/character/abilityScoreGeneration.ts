// Generated from src/domain/character/abilityScoreGeneration.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityScoreGeneration, RandomScoreMethod } from '../rules/RuleProfile.ts';
import { byDescending, sum } from '../shared/lists.ts';
import type { Rng } from '../shared/Rng.ts';

export interface RolledAbilityScores {
  readonly dice: readonly (readonly number[])[];
  readonly scores: readonly number[];
}

export function scoreOfDice(dice: readonly number[], keepHighest: number): number {
  return sum([...dice].sort(byDescending).slice(0, keepHighest));
}

export function rollAbilityScores(method: RandomScoreMethod, rng: Rng): RolledAbilityScores {
  const dice = Array.from({ length: method.rolls }, () =>
    Array.from({ length: method.dice }, () => rng.nextInt(1, method.sides)),
  );
  return { dice, scores: dice.map((set) => scoreOfDice(set, method.keepHighest)) };
}

export function areValidDice(
  method: RandomScoreMethod,
  dice: readonly (readonly number[])[],
): boolean {
  return (
    dice.length === method.rolls &&
    dice.every(
      (set) =>
        set.length === method.dice &&
        set.every((die) => Number.isInteger(die) && die >= 1 && die <= method.sides),
    )
  );
}

export function isPermutation(values: readonly number[], expected: readonly number[]): boolean {
  return [...values].sort(byDescending).join() === [...expected].sort(byDescending).join();
}

/** Null when a score is outside the table. */
export function pointBuyCost(
  scores: readonly number[],
  { pointBuy }: Pick<AbilityScoreGeneration, 'pointBuy'>,
): number | null {
  const costs = scores.flatMap((score) =>
    pointBuy.costs.filter((entry) => entry.score === score).map(({ cost }) => cost),
  );
  return costs.length === scores.length ? sum(costs) : null;
}
