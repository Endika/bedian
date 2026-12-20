// Generated from src/domain/board/secrets/walkSecrets.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../edges.ts';
import type { GridMap, Trap, Zone } from '../GridMap.ts';
import { zoneEntries } from './zoneEntries.ts';

/** A zone of the kind `trap` that says what it does. */
export type TrapZone = Zone & { trap: Trap };

/** The trap that a walk goes off in, and the number of cells it walks to be in it. */
export type TrapCut = { zone: TrapZone; steps: number };

/**
 * Where a walk is cut: the first armed trap that the creature goes into, at the step that goes into it, or null when it
 * goes into none. A zone of the kind `trap` that does not say what it does is only a thing to notice, and a trap that
 * is not armed (`isArmed`) lets the creature through. Only one trap goes off for each walk, and the walk stops there.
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

/** The zones of the kind `trigger` that a walk goes into and that nobody (`stepped`) had stepped on before. */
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
