// Generated from src/domain/mechanics/MovementPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { SizeCategory, Terrain } from '../board/GridMap.ts';

/** Tokens on the same side are not hostile to each other. */
export type Allegiance = 'party' | 'foe';

export type Crossing = 'blocked' | 'free' | 'difficult';

/** Must be pure, deterministic and in feet, whatever the cell size. */
export interface MovementPolicy {
  /** Given the terrain under all the footprint's cells; null when any cannot be crossed. */
  stepFeet(terrains: readonly Terrain[], cellFeet: number): number | null;
  /** No `stepFeet` may be lower, so searches use it as a lower bound. */
  cheapestStepFeet(cellFeet: number): number;
  /** Crossing only, without stopping there. `difficult` is priced as difficult terrain. */
  crossing(mover: SizeCategory, occupant: SizeCategory, hostile: boolean): Crossing;
}
