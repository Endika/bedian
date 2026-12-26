// Generated from src/domain/board/visibility/lightLevels.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { VisionPolicy } from '../../mechanics/VisionPolicy.ts';
import type { Cell } from '../edges.ts';
import { footprintCells } from '../footprint.ts';
import type { GridMap, Light } from '../GridMap.ts';
import type { Opacity } from './opacity.ts';
import { shadowcast } from './shadowcast.ts';

export type LightLevel = 'bright' | 'dim' | 'dark';

/** Darkest first: the position is the rank. */
export const LIGHT_LEVELS: readonly LightLevel[] = ['dark', 'dim', 'bright'];

function lightOrigins(map: GridMap, light: Light): Cell[] {
  if (light.tokenId === null) return [{ x: light.x, y: light.y }];
  return map.tokens.filter((token) => token.id === light.tokenId).flatMap(footprintCells);
}

const reachCells = (map: GridMap, light: Light): number =>
  Math.floor((light.brightFeet + light.dimFeet) / map.cellFeet);

/**
 * 1 by `y * width + x` for cells seen from where it shines, up to its outer radius plus
 * `extraCells`.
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
 * The best of all lights per cell, by `y * width + x`. Walls and closed doors stop light; windows
 * and open doors do not. A light always makes its own cell bright.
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
