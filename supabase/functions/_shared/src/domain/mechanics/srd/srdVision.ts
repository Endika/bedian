// Generated from src/domain/mechanics/srd/srdVision.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { VisionPolicy } from '../VisionPolicy.ts';

/**
 * Makes out what is this near even in darkness, whatever the senses: two cells of 5 feet. A sheet's
 * darkvision counts when it reaches farther.
 */
export const NEAR_SIGHT_FEET = 10;

/**
 * SRD 5.2.1: darkness is not seen, except within `NEAR_SIGHT_FEET` as dim. Darkvision, in range,
 * reads dim as bright and darkness as dim (drawn in grey). Distance is the straight line between
 * cell centres, as virtual tabletops measure it; the SRD's 5 feet a square is for movement.
 */
export const srdVision: VisionPolicy = {
  distanceFeet: (dx, dy, cellFeet) => Math.sqrt(dx * dx + dy * dy) * cellFeet,
  perceivedLight(level, distanceFeet, senses) {
    if (level === 'bright') return level;
    if (senses.darkvisionFeet > 0 && distanceFeet <= senses.darkvisionFeet) {
      return level === 'dim' ? 'bright' : 'dim';
    }
    return distanceFeet <= NEAR_SIGHT_FEET ? 'dim' : level;
  },
};
