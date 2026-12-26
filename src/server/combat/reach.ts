import { allegianceOf, type BoardToken } from '../../domain/board/BoardToken';
import { distanceFeet, type Footprint } from '../../domain/board/distance';
import { footprintCells } from '../../domain/board/footprint';
import type { GridMap } from '../../domain/board/GridMap';
import { buildOpacity, SIGHT_SCALE } from '../../domain/board/visibility/opacity';
import { shadowcast } from '../../domain/board/visibility/shadowcast';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy';
import { isUp } from './standing';

/** A secret door blocks too, even one the group does not know. */
export function clearLine(map: GridMap, from: Footprint, to: Footprint): boolean {
  const opacity = buildOpacity(map, SIGHT_SCALE);
  const targets = footprintCells(to);
  return footprintCells(from).some((origin) => {
    const seen = shadowcast(opacity, origin);
    return targets.some(({ x, y }) => seen[y * map.width + x] === 1);
  });
}

/** Makes a bow shot clumsy (5 feet); copies and scenery do not count. */
export function hostileNearby(
  map: Pick<GridMap, 'cellFeet'>,
  of: BoardToken,
  tokens: readonly BoardToken[],
  policy: CombatPolicy,
): boolean {
  return tokens.some(
    (other) =>
      other.copyOf === null &&
      other.side !== 'ambient' &&
      allegianceOf(other.side) !== allegianceOf(of.side) &&
      isUp(other) &&
      distanceFeet(map, of, other) <= map.cellFeet &&
      policy.allowance(
        { speedFeet: other.speedFeet, attacksPerAction: 1 },
        {
          conditions: other.conditions,
          exhaustion: other.exhaustion,
          dodging: false,
        },
      ).canAct,
  );
}
