// Generated from src/domain/board/edgeChanges.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { edgeAt } from './doors.ts';
import { type EdgeAddress, sameEdge } from './edges.ts';
import type { Edge, GridMap } from './GridMap.ts';

export type EdgeChange = { edge: EdgeAddress; to: Edge };

/**
 * Null when a change names an edge off the map. `changed` counts only real changes. Each edge may
 * be named once.
 */
export function applyEdgeChanges(
  map: GridMap,
  changes: readonly EdgeChange[],
): { map: GridMap; changed: number } | null {
  const edges = { horizontal: [...map.edges.horizontal], vertical: [...map.edges.vertical] };
  let changed = 0;
  for (const { edge, to } of changes) {
    const current = edgeAt(map, edge);
    if (!current) return null;
    if (sameEdge(current, to)) continue;
    edges[edge.axis][edge.index] = to;
    changed++;
  }
  return { map: { ...map, edges }, changed };
}
