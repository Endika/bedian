// Generated from src/domain/board/traps.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import type { GridMap, Trap, Zone } from './GridMap.ts';

export const sameTrap = (a: Trap | undefined, b: Trap | undefined): boolean =>
  a === b ||
  (a !== undefined &&
    b !== undefined &&
    a.abilityId === b.abilityId &&
    a.dc === b.dc &&
    a.damage === b.damage &&
    a.damageTypeId === b.damageTypeId &&
    a.halfOnSuccess === b.halfOnSuccess &&
    a.conditionId === b.conditionId &&
    a.rearms === b.rearms &&
    a.burstFeet === b.burstFeet);

/** The cell of the zone nearest to the middle of them all. */
export function burstStart(
  { width }: Pick<GridMap, 'width'>,
  { cells }: Pick<Zone, 'cells'>,
): Cell {
  const places = cells.map((cell) => ({ x: cell % width, y: Math.floor(cell / width) }));
  const middle = (axis: 'x' | 'y') =>
    places.reduce((sum, place) => sum + place[axis], 0) / places.length;
  const [x, y] = [middle('x'), middle('y')];
  const away = (place: Cell) => Math.hypot(place.x - x, place.y - y);
  return places.reduce((best, place) => (away(place) < away(best) ? place : best));
}
