// Generated from src/domain/mechanics/VisionPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { LightLevel } from '../board/visibility/lightLevels.ts';

export type Senses = {
  /** 0 when it cannot. */
  darkvisionFeet: number;
};

/** Must be pure and deterministic. */
export interface VisionPolicy {
  /**
   * Cells `dx`, `dy` apart, for the range of lights and darkvision. 0 for the same cell, sign
   * independent, growing with both, never less than the larger offset times `cellFeet`: sweeps stop
   * at that many cells.
   */
  distanceFeet(dx: number, dy: number, cellFeet: number): number;
  /**
   * On a cell lit at `level`, `distanceFeet` away between centres. `dark` means it makes out
   * nothing there. Never darker than `level`.
   */
  perceivedLight(level: LightLevel, distanceFeet: number, senses: Senses): LightLevel;
}
