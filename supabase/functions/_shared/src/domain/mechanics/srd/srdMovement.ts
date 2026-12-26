// Generated from src/domain/mechanics/srd/srdMovement.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { SIZE_CATEGORIES, type Terrain } from '../../board/GridMap.ts';
import type { MovementPolicy } from '../MovementPolicy.ts';

/** Feet of movement per foot crossed; water is swum, at 1 extra foot per foot. */
const TERRAIN_MULTIPLIER: Readonly<Record<Terrain, number | null>> = {
  normal: 1,
  difficult: 2,
  water: 2,
  impassable: null,
};

/** Hostile creatures can be crossed only two or more size categories apart. */
const MIN_CATEGORY_GAP = 2;

/**
 * SRD 5.2.1: a square costs 5 feet, diagonals included. A footprint costs its worst cell. Another's
 * space is difficult terrain unless it is Tiny or on your side; a hostile one is crossed only two
 * sizes apart, a Tiny one always.
 */
export const srdMovement: MovementPolicy = {
  stepFeet(terrains, cellFeet) {
    let worst = 1;
    for (const terrain of terrains) {
      const multiplier = TERRAIN_MULTIPLIER[terrain];
      if (multiplier === null) return null;
      worst = Math.max(worst, multiplier);
    }
    return cellFeet * worst;
  },
  cheapestStepFeet: (cellFeet) => cellFeet,
  crossing(mover, occupant, hostile) {
    if (!hostile || occupant === 'tiny') return 'free';
    const gap = Math.abs(SIZE_CATEGORIES.indexOf(mover) - SIZE_CATEGORIES.indexOf(occupant));
    return gap >= MIN_CATEGORY_GAP ? 'difficult' : 'blocked';
  },
};
