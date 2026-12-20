// Generated from src/domain/mechanics/PerceptionPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { LightLevel } from '../board/visibility/lightLevels.ts';

/** What a creature has going for or against it when it notices something with no effort. */
export interface Notice {
  readonly advantage: boolean;
  readonly disadvantage: boolean;
  /** What is added to the score, zero or negative. */
  readonly penalty: number;
}

/** What the rules look at when a creature tries to make something out by any sense. */
export interface Situation {
  /** Whether nothing blocks the line from the creature to the thing: no wall, closed door or object between them. */
  readonly clearLine: boolean;
  /** The ids of the conditions it has. */
  readonly conditions: readonly string[];
  /** Levels of exhaustion, 0 to 6. */
  readonly exhaustion: number;
}

/** What the rules look at when a creature tries to make something out by sight. */
export interface SightSituation extends Situation {
  /** The light on the thing as this creature perceives it, not as it is. */
  readonly light: LightLevel;
}

/** How a profile turns senses into what a creature notices without looking for it. It must be pure and deterministic. */
export interface PerceptionPolicy {
  /** The skill of the passive check when what is hidden names none. */
  readonly defaultSkillId: string;
  /** How far, in feet, a creature notices what is hidden when nothing else sets it. */
  readonly noticeFeet: number;
  /** The skill a creature hides with, whose passive check is the difficulty to notice it when nobody says another. */
  readonly hidingSkillId: string;
  /** How it notices by sight, or null when it cannot. */
  sight(situation: SightSituation): Notice | null;
  /** How it notices by hearing, or null when it cannot. Light does not matter. */
  hearing(situation: Situation): Notice | null;
  /** How it notices by smell, or null when it cannot. Light does not matter. */
  smell(situation: Situation): Notice | null;
  /** The score of a passive check with a skill bonus of `bonus`. */
  passiveScore(bonus: number, notice: Notice): number;
  /** The score of a check made on purpose, with the number a d20 showed and a skill bonus of `bonus`. */
  searchScore(natural: number, bonus: number, notice: Notice): number;
}
