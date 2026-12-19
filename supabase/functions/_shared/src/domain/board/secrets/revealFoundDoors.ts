// Generated from src/domain/board/secrets/revealFoundDoors.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type DoorResult, edgeAt, withEdgeAt, workDoor } from '../doors.ts';
import { type EdgeAddress, horizontalIndex, verticalIndex } from '../edges.ts';
import type { Edge, GridMap } from '../GridMap.ts';
import type { ZoneNotice } from './noticeAlong.ts';

/** The four edges that bound the cell at index `cell`. */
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
 * The map with every secret door that touches a `secret` zone that was found revealed, as the game master
 * reveals one by hand: a plain door that keeps its state, so one that is open stays open. A door that was
 * already revealed is not touched, and the same door found through two zones is revealed once. Null when no
 * door is revealed, so that a find that touches none leaves the map as it was.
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
