// Generated from src/domain/mechanics/srd/srdVision.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { VisionPolicy } from '../VisionPolicy.ts';

/**
 * SRD 5.2.1 vision: bright and dim light are seen and darkness is not. Darkvision, within its
 * range, makes dim light read as bright and darkness as dim (drawn in grey). Distance is the
 * straight line between the centres of two cells, as virtual tabletops measure it, so a diagonal is
 * longer than a row or a column (the SRD's own count of 5 feet a square is for movement).
 */
export const srdVision: VisionPolicy = {
  distanceFeet: (dx, dy, cellFeet) => Math.sqrt(dx * dx + dy * dy) * cellFeet,
  perceivedLight(level, distanceFeet, senses) {
    if (level === 'bright' || senses.darkvisionFeet <= 0 || distanceFeet > senses.darkvisionFeet) {
      return level;
    }
    return level === 'dim' ? 'bright' : 'dim';
  },
};
