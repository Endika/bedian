// Generated from src/domain/board/secrets/revealFoundDoors.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type DoorResult, edgeAt, withEdgeAt, workDoor } from '../doors.ts';
import { type EdgeAddress, horizontalIndex, verticalIndex } from '../edges.ts';
import type { Edge, GridMap } from '../GridMap.ts';
import type { ZoneNotice } from './noticeAlong.ts';

function edgesOf(width: number, cell: number): EdgeAddress[] {
  const x = cell % width;
  const y = Math.floor(cell / width);
  return [
    { axis: 'horizontal', index: horizontalIndex(width, x, y) },
    { axis: 'horizontal', index: horizontalIndex(width, x, y + 1) },
    { axis: 'vertical', index: verticalIndex(width, x, y) },
    { axis: 'vertical', index: verticalIndex(width, x + 1, y) },
  ];
}

/**
 * A found secret door becomes a plain one keeping its state, as when the game master reveals it.
 * Null when no door is revealed.
 */
export function revealFoundDoors(map: GridMap, noticed: readonly ZoneNotice[]): GridMap | null {
  const found = new Set(noticed.filter(({ found: met }) => met).map(({ zoneId }) => zoneId));
  let revealed = map;
  for (const zone of map.zones) {
    if (zone.kind !== 'secret' || !found.has(zone.id)) continue;
    for (const cell of zone.cells) {
      for (const address of edgesOf(map.width, cell)) {
        const edge = edgeAt(revealed, address) as Edge;
        if (edge.kind !== 'secretDoor') continue;
        const worked = workDoor(edge, 'reveal') as Extract<DoorResult, { ok: true }>;
        revealed = withEdgeAt(revealed, address, worked.edge);
      }
    }
  }
  return revealed === map ? null : revealed;
}
