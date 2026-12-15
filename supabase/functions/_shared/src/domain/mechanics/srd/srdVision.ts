// Generated from src/domain/mechanics/srd/srdVision.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { VisionPolicy } from '../VisionPolicy.ts';

/**
 * How far every creature makes out what is next to it even in darkness, whatever its senses: two
 * cells of 5 feet. A sheet's darkvision counts instead when it reaches farther.
 */
export const NEAR_SIGHT_FEET = 10;

/**
 * SRD 5.2.1 vision: bright and dim light are seen and darkness is not, except within
 * `NEAR_SIGHT_FEET`, where darkness reads as dim. Darkvision, within its
 * range, makes dim light read as bright and darkness as dim (drawn in grey). Distance is the
 * straight line between the centres of two cells, as virtual tabletops measure it, so a diagonal is
 * longer than a row or a column (the SRD's own count of 5 feet a square is for movement).
 */
export const srdVision: VisionPolicy = {
  distanceFeet: (dx, dy, cellFeet) => Math.sqrt(dx * dx + dy * dy) * cellFeet,
  perceivedLight(level, distanceFeet, senses) {
    if (level === 'bright') return level;
    if (senses.darkvisionFeet > 0 && distanceFeet <= senses.darkvisionFeet) {
      return level === 'dim' ? 'bright' : 'dim';
    }
    return level === 'dark' && distanceFeet <= NEAR_SIGHT_FEET ? 'dim' : level;
  },
};
