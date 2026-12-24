// Generated from src/domain/mechanics/RestPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The most days a campaign counts, as the database allows. */
export const MAX_DAY = 100_000;

import type { VitalStatus } from './CombatPolicy.ts';

/** The most days one journey closes at once. */
export const MAX_JOURNEY_DAYS = 30;

/** What the rules look at of a creature that goes through a long rest. */
export interface Sleeper {
  readonly status: VitalStatus;
  readonly hitPoints: number;
  readonly maxHitPoints: number;
  readonly temporaryHitPoints: number;
  /** Levels of exhaustion, 0 to 6. */
  readonly exhaustion: number;
  /** How many hit dice it has, by the number of sides of the die. */
  readonly hitDice: Readonly<Record<string, number>>;
  /** How many hit dice it has spent since it last rested, by the number of sides of the die. */
  readonly spentHitDice: Readonly<Record<string, number>>;
  /** What a hit die adds to its roll. */
  readonly constitutionModifier: number;
}

/** What a class gives of the hit dice of a character: as many dice as levels, of the die of the class. */
export interface ClassHitDie {
  readonly level: number;
  readonly die: number;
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
  /** The conditions a creature still has when it wakes up from a long rest. */
  conditionsAfterLongRest(conditions: readonly string[]): readonly string[];
  /** Whether a creature in this state can start a short rest, which is what lets it spend hit dice. */
  shortRestStarts(status: VitalStatus): boolean;
  /** The hit dice a creature has, by the number of sides of the die, given what its classes give. */
  hitDicePool(classes: readonly ClassHitDie[]): Readonly<Record<string, number>>;
  /** How many hit dice of each size a creature can still spend. */
  hitDiceLeft(sleeper: Sleeper): Readonly<Record<string, number>>;
  /** What is rolled to spend a hit die of that many sides, or null when the creature cannot spend one. */
  hitDieRoll(sleeper: Sleeper, sides: number): string | null;
  /** The creature after it spends a hit die of that many sides, given the total that was rolled for it. */
  afterHitDie(sleeper: Sleeper, sides: number, rolled: number): Sleeper;
}
