// Generated from src/domain/board/secrets/walkSecrets.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../edges.ts';
import type { GridMap, Trap, Zone } from '../GridMap.ts';
import { zoneEntries } from './zoneEntries.ts';

export type TrapZone = Zone & { trap: Trap };

export type TrapCut = { zone: TrapZone; steps: number };

/**
 * One trap per walk, which stops there. A `trap` zone with no `trap` is only a thing to notice, and
 * one not armed lets the creature through.
 */
export function trapCut(
  map: Pick<GridMap, 'width' | 'zones'>,
  isArmed: (zoneId: string) => boolean,
  start: Cell,
  cells: readonly Cell[],
  size: number,
): TrapCut | null {
  const traps = map.zones.filter(
    (zone): zone is TrapZone => zone.kind === 'trap' && zone.trap !== undefined && isArmed(zone.id),
  );
  const first = zoneEntries(map, traps, start, cells, size)[0];
  return first
    ? { zone: traps.find(({ id }) => id === first.zoneId) as TrapZone, steps: first.steps }
    : null;
}

export function newTriggers(
  map: Pick<GridMap, 'width' | 'zones'>,
  stepped: ReadonlySet<string>,
  start: Cell,
  cells: readonly Cell[],
  size: number,
): string[] {
  const triggers = map.zones.filter(({ kind, id }) => kind === 'trigger' && !stepped.has(id));
  return zoneEntries(map, triggers, start, cells, size).map(({ zoneId }) => zoneId);
}
