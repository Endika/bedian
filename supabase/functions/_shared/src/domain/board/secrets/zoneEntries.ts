// Generated from src/domain/board/secrets/zoneEntries.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../edges.ts';
import { footprintCells } from '../footprint.ts';
import type { GridMap, Zone } from '../GridMap.ts';

/** A zone that a walk goes into, and the step of the walk that goes into it: the number of cells walked when it does, the first being 1. */
export type ZoneEntry = { zoneId: string; steps: number };

/**
 * The zones that a creature of `size` cells that walks `cells` from `start` goes into, each at the first step that puts
 * a cell of its footprint on the zone while no cell of it was there the step before: to go on inside a zone, or to
 * stand on one from the start, is not to go into it. The entries are in the order of the walk and, at the same step,
 * of the order of `zones`.
 */
export function zoneEntries(
  map: Pick<GridMap, 'width'>,
  zones: readonly Pick<Zone, 'id' | 'cells'>[],
  start: Cell,
  cells: readonly Cell[],
  size: number,
): ZoneEntry[] {
  const inside = (zone: Pick<Zone, 'cells'>, at: Cell): boolean => {
    const held = new Set(footprintCells({ ...at, size }).map(({ x, y }) => y * map.width + x));
    return zone.cells.some((cell) => held.has(cell));
  };
  const entries: ZoneEntry[] = [];
  const entered = new Set<string>();
  cells.forEach((cell, index) => {
    const before = index === 0 ? start : (cells[index - 1] as Cell);
    for (const zone of zones) {
      if (entered.has(zone.id) || !inside(zone, cell) || inside(zone, before)) continue;
      entered.add(zone.id);
      entries.push({ zoneId: zone.id, steps: index + 1 });
    }
  });
  return entries;
}
