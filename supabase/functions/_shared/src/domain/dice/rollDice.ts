// Generated from src/domain/dice/rollDice.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Rng } from '../shared/Rng.ts';
import type { DiceSpec } from './DiceSpec.ts';
import { evaluateSpec } from './evaluateSpec.ts';
import type { RollOutcome } from './RollOutcome.ts';

export function rollDice(spec: DiceSpec, rng: Rng): RollOutcome {
  return evaluateSpec(spec, ({ count, sides }) =>
    Array.from({ length: count }, () => rng.nextInt(1, sides)),
  );
}
