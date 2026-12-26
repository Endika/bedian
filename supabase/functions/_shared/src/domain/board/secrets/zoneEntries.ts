// Generated from src/domain/board/secrets/zoneEntries.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../edges.ts';
import { footprintCells } from '../footprint.ts';
import type { GridMap, Zone } from '../GridMap.ts';

/** `steps` counts the cells walked on entering, the first being 1. */
export type ZoneEntry = { zoneId: string; steps: number };

/**
 * Entering means no footprint cell was on the zone the step before: moving on inside it, or
 * starting on it, is not entering. Ordered by step, then by `zones`.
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
