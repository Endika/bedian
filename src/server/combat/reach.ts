import { cellOfCode } from '../../domain/board/areaCells';
import { allegianceOf, type BoardToken } from '../../domain/board/BoardToken';
import { distanceFeet, type Footprint } from '../../domain/board/distance';
import type { Cell } from '../../domain/board/edges';
import { footprintCells } from '../../domain/board/footprint';
import type { GridMap } from '../../domain/board/GridMap';
import { buildOpacity, type Opacity, SIGHT_SCALE } from '../../domain/board/visibility/opacity';
import { shadowcast } from '../../domain/board/visibility/shadowcast';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy';
import { isUp } from './standing';

type Opens = (cell: Cell) => boolean;

/** What is open from each place of a map, which never changes in place: an aim asks for it hundreds of times. */
const views = new WeakMap<GridMap, { opacity: Opacity; from: Map<string, Opens> }>();

function openFrom(map: GridMap, from: Footprint): Opens {
  const known = views.get(map) ?? { opacity: buildOpacity(map, SIGHT_SCALE), from: new Map() };
  // Stryker disable next-line CallExpression: equivalent, forgetting it only takes longer
  views.set(map, known);
  const place = `${from.x},${from.y},${from.size}`;
  const open = known.from.get(place) ?? look(map, known.opacity, from);
  // Stryker disable next-line CallExpression: equivalent, forgetting it only takes longer
  known.from.set(place, open);
  return open;
}

function look(map: GridMap, opacity: Opacity, from: Footprint): Opens {
  const seen = footprintCells(from).map((origin) => shadowcast(opacity, origin));
  return ({ x, y }) => seen.some((one) => one[y * map.width + x] === 1);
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
