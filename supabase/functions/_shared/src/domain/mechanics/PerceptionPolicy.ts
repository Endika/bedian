// Generated from src/domain/mechanics/PerceptionPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { LightLevel } from '../board/visibility/lightLevels.ts';

export interface Notice {
  readonly advantage: boolean;
  readonly disadvantage: boolean;
  /** Zero or negative. */
  readonly penalty: number;
}

export interface Situation {
  /** No wall, closed door or object between. */
  readonly clearLine: boolean;
  readonly conditions: readonly string[];
  /** 0 to 6. */
  readonly exhaustion: number;
}

export interface SightSituation extends Situation {
  /** As this creature perceives it, not as it is. */
  readonly light: LightLevel;
}

/** Must be pure and deterministic. */
export interface PerceptionPolicy {
  /** When what is hidden names no skill. */
  readonly defaultSkillId: string;
  /** In feet, when nothing else sets it. */
  readonly noticeFeet: number;
  /** Its passive check is the DC to notice a hiding creature, unless set otherwise. */
  readonly hidingSkillId: string;
  /** Null when it cannot. */
  sight(situation: SightSituation): Notice | null;
  /** Null when it cannot. Light does not matter. */
  hearing(situation: Situation): Notice | null;
  /** Null when it cannot. Light does not matter. */
  smell(situation: Situation): Notice | null;
  passiveScore(bonus: number, notice: Notice): number;
  /** A check made on purpose, `natural` being the d20. */
  searchScore(natural: number, bonus: number, notice: Notice): number;
}
