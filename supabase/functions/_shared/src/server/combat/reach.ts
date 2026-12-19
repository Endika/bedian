// Generated from src/server/combat/reach.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { allegianceOf, type BoardToken } from '../../domain/board/BoardToken.ts';
import { footprintCells } from '../../domain/board/footprint.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import { buildOpacity, SIGHT_SCALE } from '../../domain/board/visibility/opacity.ts';
import { shadowcast } from '../../domain/board/visibility/shadowcast.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { CombatantRow } from './ports.ts';
import { isUp } from './standing.ts';

type Footprint = Pick<BoardToken, 'x' | 'y' | 'size'>;

/** The feet between two creatures: the nearest cells of the two, a diagonal step costing what a straight one does, as a walk does. */
export function distanceFeet(
  map: Pick<GridMap, 'cellFeet'>,
  from: Footprint,
  to: Footprint,
): number {
  const near = footprintCells(from).flatMap((a) =>
    footprintCells(to).map((b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))),
  );
  return Math.min(...near) * map.cellFeet;
}

/**
 * Whether one creature can see a cell of the other along a line the walls leave open: closed, locked and secret
 * doors block it as walls do, and windows, open doors, terrain and other creatures do not. The map is the whole one, so
 * a secret door stops it whether the group knows of it or not.
 */
export function clearLine(map: GridMap, from: Footprint, to: Footprint): boolean {
  const opacity = buildOpacity(map, SIGHT_SCALE);
  const targets = footprintCells(to);
  return footprintCells(from).some((origin) => {
    const seen = shadowcast(opacity, origin);
    return targets.some(({ x, y }) => seen[y * map.width + x] === 1);
  });
}

/**
 * Whether a hostile creature that can act stands within 5 feet of `of`: what makes a shot with a bow clumsy. Copies
 * and the scenery are not creatures that fight, and a creature is hostile to the other side.
 */
export function hostileNearby(
  map: Pick<GridMap, 'cellFeet'>,
  of: BoardToken,
  tokens: readonly BoardToken[],
  policy: CombatPolicy,
  rows: readonly CombatantRow[],
): boolean {
  return tokens.some(
    (other) =>
      other.id !== of.id &&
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
          dodging: rows.find(({ tokenId }) => tokenId === other.id)?.dodging ?? false,
        },
      ).canAct,
  );
}
