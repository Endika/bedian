// Generated from src/domain/board/edgeChanges.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { edgeAt } from './doors.ts';
import { type EdgeAddress, sameEdge } from './edges.ts';
import type { Edge, GridMap } from './GridMap.ts';

/** An edge of the map and what it is to become. */
export type EdgeChange = { edge: EdgeAddress; to: Edge };

/**
 * The map with every change made, and how many of them were a real change (an edge that already is
 * what it is asked to be does not count), or null when a change names an edge that is not on the map.
 * Each edge may be named once.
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
