// Generated from src/domain/board/visibility/lightLevels.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { VisionPolicy } from '../../mechanics/VisionPolicy.ts';
import type { Cell } from '../edges.ts';
import { footprintCells } from '../footprint.ts';
import type { GridMap, Light } from '../GridMap.ts';
import type { Opacity } from './opacity.ts';
import { shadowcast } from './shadowcast.ts';

export type LightLevel = 'bright' | 'dim' | 'dark';

/** From the darkest to the brightest: a level's position here is its rank. */
export const LIGHT_LEVELS: readonly LightLevel[] = ['dark', 'dim', 'bright'];

/**
 * The cells a light shines from: its own, or those of the token that carries it. A light whose
 * carrier is not on the map shines from nowhere.
 */
function lightOrigins(map: GridMap, light: Light): Cell[] {
  if (light.tokenId === null) return [{ x: light.x, y: light.y }];
  return map.tokens.filter((token) => token.id === light.tokenId).flatMap(footprintCells);
}

/** How many cells away, at most, a light can reach. */
const reachCells = (map: GridMap, light: Light): number =>
  Math.floor((light.brightFeet + light.dimFeet) / map.cellFeet);

/**
 * The cells a light reaches, as 1s by `y * width + x`: those that can be seen from any cell it
 * shines from, up to its outer radius plus `extraCells`. Walls and closed doors cut it; windows and
 * open doors do not.
 */
export function lightReach(
  map: GridMap,
  opacity: Opacity,
  light: Light,
  extraCells = 0,
): Uint8Array {
  const reached = new Uint8Array(map.width * map.height);
  const reach = reachCells(map, light) + extraCells;
  for (const origin of lightOrigins(map, light)) {
    shadowcast(opacity, origin, reach).forEach((isSeen, index) => {
      if (isSeen === 1) reached[index] = 1;
    });
  }
  return reached;
}

/**
 * The light on every cell, by `y * width + x`: the best of all the lights that reach it. A light
 * reaches the cells it can see from where it shines, so walls and closed doors stop it, windows
 * and open doors do not. Up to `brightFeet` away, by the distance of the policy, is bright, and
 * `dimFeet` more is dim. A light always makes its own cell bright.
 */
export function lightLevels(
  map: GridMap,
  opacity: Opacity,
  lights: readonly Light[],
  policy: VisionPolicy,
  floor: LightLevel = map.ambientLight,
): LightLevel[] {
  const best = new Uint8Array(map.width * map.height).fill(LIGHT_LEVELS.indexOf(floor));
  for (const light of lights) {
    const dimLimit = light.brightFeet + light.dimFeet;
    const reach = reachCells(map, light);
    for (const origin of lightOrigins(map, light)) {
      shadowcast(opacity, origin, reach).forEach((isSeen, index) => {
        if (isSeen === 0) return;
        const feet = policy.distanceFeet(
          (index % map.width) - origin.x,
          Math.floor(index / map.width) - origin.y,
          map.cellFeet,
        );
        const level = feet <= light.brightFeet ? 2 : feet <= dimLimit ? 1 : 0;
        best[index] = Math.max(best[index] as number, level);
      });
    }
  }
  return Array.from(best, (rank) => LIGHT_LEVELS[rank] as LightLevel);
}
