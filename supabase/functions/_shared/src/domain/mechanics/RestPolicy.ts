// Generated from src/domain/mechanics/RestPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { VitalStatus } from './CombatPolicy.ts';

/** What the rules look at of a creature that goes through a long rest. */
export interface Sleeper {
  readonly status: VitalStatus;
  readonly hitPoints: number;
  readonly maxHitPoints: number;
  readonly temporaryHitPoints: number;
  /** Levels of exhaustion, 0 to 6. */
  readonly exhaustion: number;
  /** How many hit dice it has spent since it last rested, by the number of sides of the die. */
  readonly spentHitDice: Readonly<Record<string, number>>;
}

/**
 * What a long rest does for a creature in its state: `rests` gives it the whole rest, `wakes` only gets it
 * up from the ground, `refused` stops the rest of everyone until it is seen to, and `out` is not part of it.
 */
export type LongRestKind = 'rests' | 'wakes' | 'refused' | 'out';

/** How a profile lets a creature recover when the day ends. It must be pure and deterministic: whoever calls rolls the dice. */
export interface RestPolicy {
  longRestKind(status: VitalStatus): LongRestKind;
  /** The dice to roll before the rest is applied, or null when it needs none. */
  longRestRoll(sleeper: Sleeper): string | null;
  /** The creature after the rest, given what was rolled for it (null when nothing was). */
  afterLongRest(sleeper: Sleeper, rolled: number | null): Sleeper;
}
