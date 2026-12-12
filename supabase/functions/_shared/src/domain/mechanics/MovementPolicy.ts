// Generated from src/domain/mechanics/MovementPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { SizeCategory, Terrain } from '../board/GridMap.ts';

/** Which side a token is on; two tokens on the same side are not hostile to each other. */
export type Allegiance = 'party' | 'foe';

/** What crossing the space of another creature is like: not allowed, as plain as open ground, or as slow as difficult terrain. */
export type Crossing = 'blocked' | 'free' | 'difficult';

/**
 * How a profile prices a step and who can be walked through. It must be pure and deterministic and
 * work in feet, whatever the size of a cell.
 */
export interface MovementPolicy {
  /**
   * The feet that entering a footprint costs, given the terrain under all of its cells, or null when
   * any of them cannot be crossed.
   */
  stepFeet(terrains: readonly Terrain[], cellFeet: number): number | null;
  /** The least a step can ever cost; no `stepFeet` may be lower, so searches can use it as a lower bound. */
  cheapestStepFeet(cellFeet: number): number;
  /**
   * What it is like for a creature of the `mover` category to cross the space of one of the
   * `occupant` category, as long as it does not stop there. A `difficult` space is priced as
   * difficult terrain, so it never costs less than the cheapest step.
   */
  crossing(mover: SizeCategory, occupant: SizeCategory, hostile: boolean): Crossing;
}
