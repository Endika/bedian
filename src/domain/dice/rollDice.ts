import type { Rng } from '../shared/Rng';
import type { DiceSpec } from './DiceSpec';
import { evaluateSpec } from './evaluateSpec';
import type { RollOutcome } from './RollOutcome';

export function rollDice(spec: DiceSpec, rng: Rng): RollOutcome {
  return evaluateSpec(spec, ({ count, sides }) =>
    Array.from({ length: count }, () => rng.nextInt(1, sides)),
  );
}
