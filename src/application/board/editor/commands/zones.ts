import { sameClue } from '../../../../domain/board/clues';
import {
  CLUE_ZONE_KINDS,
  type Clue,
  type GridMap,
  TRAP_ZONE_KINDS,
  type Trap,
  type Zone,
  type ZoneKind,
} from '../../../../domain/board/GridMap';
import type { SrdTrap } from '../../../../domain/board/secrets/srdTraps';
import { sameTrap } from '../../../../domain/board/traps';
import { accepted, unchanged } from './accepted';

export type ZoneDraft = { id: string; kind: ZoneKind; name: string; cells: readonly number[] };

/** A zone of the painted cells, with no check and no skill; the same map when it would not be valid (no cells, a repeated id…). */
export function createZone(map: GridMap, draft: ZoneDraft): GridMap {
  const zone: Zone = {
    id: draft.id,
    kind: draft.kind,
    name: draft.name,
    dc: null,
    skillId: null,
    cells: [...new Set(draft.cells)].sort((a, b) => a - b),
  };
  return accepted({ ...map, zones: [...map.zones, zone] }, map);
}

function withZone(map: GridMap, id: string, change: (zone: Zone) => Zone | null): GridMap {
  const at = map.zones.findIndex((zone) => zone.id === id);
  if (at === -1) return map;
  const current = map.zones[at] as Zone;
  const changed = change(current);
  if (changed === current) return map;
  const zones = map.zones.slice();
  if (changed === null) zones.splice(at, 1);
  else zones[at] = changed;
  return accepted({ ...map, zones }, map);
}

/** Adds the cells to the zone; the same map when they are all in it already or the zone does not exist. */
export function addZoneCells(map: GridMap, id: string, cells: readonly number[]): GridMap {
  return withZone(map, id, (zone) => {
    const fresh = [...new Set(cells)].filter((cell) => !zone.cells.includes(cell));
    return fresh.length === 0
      ? zone
      : { ...zone, cells: [...zone.cells, ...fresh].sort((a, b) => a - b) };
  });
}

/** Takes the cells out of the zone; a zone left with none is deleted. */
export function removeZoneCells(map: GridMap, id: string, cells: readonly number[]): GridMap {
  return withZone(map, id, (zone) => {
    const gone = new Set(cells);
    if (!zone.cells.some((cell) => gone.has(cell))) return zone;
    const left = zone.cells.filter((cell) => !gone.has(cell));
    return left.length === 0 ? null : { ...zone, cells: left };
  });
}

export type ZonePatch = Partial<Pick<Zone, 'kind' | 'name' | 'dc' | 'skillId'>>;

/** Changes the type, name, check or skill of a zone; the same map when nothing differs or the result would not be valid. A zone that stops hiding something loses its clue, which would be told of nothing, and one that stops being a trap loses what it did. */
export function updateZone(map: GridMap, id: string, patch: ZonePatch): GridMap {
  const current = map.zones.find((zone) => zone.id === id);
  if (!current || unchanged(current, patch)) return map;
  return withZone(map, id, (zone) => {
    const { clue, trap, ...rest } = { ...zone, ...patch };
    return {
      ...rest,
      ...(clue && CLUE_ZONE_KINDS.includes(rest.kind) ? { clue } : {}),
      ...(trap && TRAP_ZONE_KINDS.includes(rest.kind) ? { trap } : {}),
    };
  });
}

/** Gives the trap what happens to whoever walks into it, or takes it away with `null` and leaves it to be only noticed; the same map when nothing differs, the zone is not a trap or the result would not be valid. */
export function setZoneTrap(map: GridMap, id: string, trap: Trap | null): GridMap {
  return withZone(map, id, (zone) => {
    if (trap === null) {
      const { trap: _taken, ...rest } = zone;
      return zone.trap === undefined ? zone : rest;
    }
    return sameTrap(zone.trap, trap) ? zone : { ...zone, trap };
  });
}

/** Makes the zone the trap of the SRD: its name, the check to notice it and what happens to whoever walks in. */
export function applySrdTrap(map: GridMap, id: string, srd: SrdTrap): GridMap {
  return withZone(map, id, (zone) =>
    zone.name === srd.name &&
    zone.dc === srd.dc &&
    zone.skillId === srd.skillId &&
    sameTrap(zone.trap, srd.trap)
      ? zone
      : { ...zone, name: srd.name, dc: srd.dc, skillId: srd.skillId, trap: srd.trap },
  );
}

/** Gives the zone its clue, or takes it away with `null`; the same map when nothing differs, the zone hides nothing or the clue would not be valid. */
export function setZoneClue(map: GridMap, id: string, clue: Clue | null): GridMap {
  return withZone(map, id, (zone) => {
    if (clue === null) {
      const { clue: _taken, ...rest } = zone;
      return zone.clue === undefined ? zone : rest;
    }
    return sameClue(zone.clue, clue) ? zone : { ...zone, clue };
  });
}

export function deleteZone(map: GridMap, id: string): GridMap {
  return withZone(map, id, () => null);
}
