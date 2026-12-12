// Generated from src/domain/board/visibility/computeVisibility.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Senses, VisionPolicy } from '../../mechanics/VisionPolicy.ts';
import { footprintCells } from '../footprint.ts';
import type { GridMap, Light } from '../GridMap.ts';
import { LIGHT_LEVELS, type LightLevel, lightLevels } from './lightLevels.ts';
import { buildOpacity, SIGHT_SCALE } from './opacity.ts';
import { shadowcast } from './shadowcast.ts';

/** A token that looks, with what its creature senses beyond sight (none when left out). */
export type Viewer = { tokenId: string; senses?: Senses };

/**
 * What the group sees, by `y * width + x` for the cells. `inSight` is whether any viewer has a
 * clear line to the cell, lit or not; `light` is the light on it, for drawing; `perceived` is the
 * best light that any viewer with the cell in sight makes out there, by the policy, and `dark`
 * when none does: a cell that is in sight but dark is not really seen.
 */
export type Visibility = {
  inSight: readonly boolean[];
  light: readonly LightLevel[];
  perceived: readonly LightLevel[];
  /** The ids of the tokens the group makes out. */
  visibleTokens: ReadonlySet<string>;
};

const BLIND: Senses = { darkvisionFeet: 0 };

/**
 * Line of sight and light for the viewers of a group, whose sight is pooled. Walls, closed and
 * locked doors and secret doors in any state block sight; windows and open doors do not, and
 * neither terrain nor other tokens do. A viewer that is not on the map sees nothing. A token is
 * visible when one of its cells is perceived, and a viewer's own token is always visible. A large
 * viewer looks from each of its cells. Without fog every cell is in sight and every token visible,
 * `perceived` is then the light as it is, and the light is still worked out.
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
