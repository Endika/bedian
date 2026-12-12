import type { Rng } from '../shared/Rng';
import type { DiceSpec } from './DiceSpec';
import { evaluateSpec } from './evaluateSpec';
import type { RollOutcome } from './RollOutcome';

/** Rolls every die of the spec with the given generator; the same generator state gives the same outcome. */
export function rollDice(spec: DiceSpec, rng: Rng): RollOutcome {
  return evaluateSpec(spec, ({ count, sides }) =>
    Array.from({ length: count }, () => rng.nextInt(1, sides)),
  );
}
