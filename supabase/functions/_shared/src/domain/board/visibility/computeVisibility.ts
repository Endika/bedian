// Generated from src/domain/board/visibility/computeVisibility.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Senses, VisionPolicy } from '../../mechanics/VisionPolicy.ts';
import { footprintCells } from '../footprint.ts';
import type { GridMap, Light } from '../GridMap.ts';
import { LIGHT_LEVELS, type LightLevel, lightLevels } from './lightLevels.ts';
import { buildOpacity, SIGHT_SCALE } from './opacity.ts';
import { shadowcast } from './shadowcast.ts';

/** No `senses` means none beyond sight. */
export type Viewer = { tokenId: string; senses?: Senses };

/**
 * Cells by `y * width + x`. `inSight`: some viewer has a clear line, lit or not. `light`: for
 * drawing. `perceived`: the best light a viewer in sight makes out; a cell in sight but `dark` is
 * not really seen.
 */
export type Visibility = {
  inSight: readonly boolean[];
  light: readonly LightLevel[];
  perceived: readonly LightLevel[];
  visibleTokens: ReadonlySet<string>;
};

const BLIND: Senses = { darkvisionFeet: 0 };

/**
 * The group's sight is pooled; a large viewer looks from each of its cells; one not on the map sees
 * nothing. A viewer's own token is always visible. Neither terrain nor tokens block sight. Without
 * fog every cell is in sight and every token visible, and `perceived` is the light.
 */
export function computeVisibility(
  map: GridMap,
  viewers: readonly Viewer[],
  lights: readonly Light[],
  policy: VisionPolicy,
): Visibility {
  const opacity = buildOpacity(map, SIGHT_SCALE);
  const light = lightLevels(map, opacity, lights, policy);
  const cellCount = map.width * map.height;
  if (!map.fog) {
    return {
      inSight: Array.from({ length: cellCount }, () => true),
      light,
      perceived: light,
      visibleTokens: new Set(map.tokens.map((token) => token.id)),
    };
  }

  const eyes = viewers.flatMap((viewer) => {
    const token = map.tokens.find((candidate) => candidate.id === viewer.tokenId);
    return token === undefined
      ? []
      : footprintCells(token).map((origin) => ({
          origin,
          senses: viewer.senses ?? BLIND,
          seen: shadowcast(opacity, origin),
        }));
  });
  const perceived = Array.from({ length: cellCount }, (_, index) => {
    const x = index % map.width;
    const y = Math.floor(index / map.width);
    let best = 0;
    for (const { origin, senses, seen } of eyes) {
      if (seen[index] === 0) continue;
      const feet = policy.distanceFeet(x - origin.x, y - origin.y, map.cellFeet);
      const level = policy.perceivedLight(light[index] as LightLevel, feet, senses);
      best = Math.max(best, LIGHT_LEVELS.indexOf(level));
    }
    return LIGHT_LEVELS[best] as LightLevel;
  });
  const own = new Set(viewers.map((viewer) => viewer.tokenId));
  return {
    inSight: Array.from({ length: cellCount }, (_, index) =>
      eyes.some(({ seen }) => seen[index] === 1),
    ),
    light,
    perceived,
    visibleTokens: new Set(
      map.tokens
        .filter(
          (token) =>
            own.has(token.id) ||
            footprintCells(token).some(({ x, y }) => perceived[y * map.width + x] !== 'dark'),
        )
        .map((token) => token.id),
    ),
  };
}
