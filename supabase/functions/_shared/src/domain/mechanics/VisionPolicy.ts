// Generated from src/domain/mechanics/VisionPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { LightLevel } from '../board/visibility/lightLevels.ts';

/** What a creature senses beyond plain sight. */
export type Senses = {
  /** How far it sees in the dark, in feet; 0 when it cannot. */
  darkvisionFeet: number;
};

/** How a profile turns light and senses into what a creature makes out. It must be pure and deterministic. */
export interface VisionPolicy {
  /**
   * The distance in feet between two cells that are `dx` columns and `dy` rows apart, for the range
   * of lights and of darkvision. Zero for the same cell, the same whatever the signs of `dx` and
   * `dy`, growing with both, and never less than the larger offset times `cellFeet`: sweeps stop
   * at that many cells.
   */
  distanceFeet(dx: number, dy: number, cellFeet: number): number;
  /**
   * The light a creature with these senses perceives on a cell that is lit at `level` and
   * `distanceFeet` away (a straight line between centres): `dark` means it makes out nothing
   * there, so a creature on that cell is unseen. Never darker than `level`.
   */
  perceivedLight(level: LightLevel, distanceFeet: number, senses: Senses): LightLevel;
}
