// Generated from src/server/combat/reach.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { cellOfCode } from '../../domain/board/areaCells.ts';
import { allegianceOf, type BoardToken } from '../../domain/board/BoardToken.ts';
import { distanceFeet, type Footprint } from '../../domain/board/distance.ts';
import type { Cell } from '../../domain/board/edges.ts';
import { footprintCells } from '../../domain/board/footprint.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import { buildOpacity, SIGHT_SCALE } from '../../domain/board/visibility/opacity.ts';
import { shadowcast } from '../../domain/board/visibility/shadowcast.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import { isUp } from './standing.ts';

function openFrom(map: GridMap, from: Footprint): (cell: Cell) => boolean {
  const opacity = buildOpacity(map, SIGHT_SCALE);
  const views = footprintCells(from).map((origin) => shadowcast(opacity, origin));
  return ({ x, y }) => views.some((seen) => seen[y * map.width + x] === 1);
}

/** A secret door blocks too, even one the group does not know. */
export function clearLine(map: GridMap, from: Footprint, to: Footprint): boolean {
  return footprintCells(to).some(openFrom(map, from));
}

/** The cells of an area that no wall shelters. */
export const unsheltered = (map: GridMap, from: Footprint, cells: readonly number[]): number[] => {
  const open = openFrom(map, from);
  return cells.filter((code) => open(cellOfCode(code)));
};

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
