// Generated from src/domain/mechanics/RestPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** As the database allows. */
export const MAX_DAY = 100_000;

import type { VitalStatus } from './CombatPolicy.ts';

/** At once. */
export const MAX_JOURNEY_DAYS = 30;

/** Going through a long rest. */
export interface Sleeper {
  readonly status: VitalStatus;
  readonly hitPoints: number;
  readonly maxHitPoints: number;
  readonly temporaryHitPoints: number;
  /** 0 to 6. */
  readonly exhaustion: number;
  /** By number of sides. */
  readonly hitDice: Readonly<Record<string, number>>;
  /** Since it last rested, by number of sides. */
  readonly spentHitDice: Readonly<Record<string, number>>;
  /** Added to the roll of a hit die. */
  readonly constitutionModifier: number;
}

export interface ClassHitDie {
  readonly level: number;
  readonly die: number;
}

/**
 * `wakes` only gets it up from the ground, `refused` stops everyone's rest until seen to, `out`
 * takes no part.
 */
export type LongRestKind = 'rests' | 'wakes' | 'refused' | 'out';

export interface RestPolicy {
  longRestKind(status: VitalStatus): LongRestKind;
  /** Rolled before the rest is applied; null when none. */
  longRestRoll(sleeper: Sleeper): string | null;
  /** `rolled` is null when nothing was. */
  afterLongRest(sleeper: Sleeper, rolled: number | null): Sleeper;
  /** Those still there on waking. */
  conditionsAfterLongRest(conditions: readonly string[]): readonly string[];
  /** A short rest is what lets hit dice be spent. */
  shortRestStarts(status: VitalStatus): boolean;
  hitDicePool(classes: readonly ClassHitDie[]): Readonly<Record<string, number>>;
  hitDiceLeft(sleeper: Sleeper): Readonly<Record<string, number>>;
  /** Null when it cannot spend one. */
  hitDieRoll(sleeper: Sleeper, sides: number): string | null;
  afterHitDie(sleeper: Sleeper, sides: number, rolled: number): Sleeper;
}
