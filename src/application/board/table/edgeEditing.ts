import { edgeAt } from '../../../domain/board/doors';
import type { EdgeChange } from '../../../domain/board/edgeChanges';
import { type EdgeAddress, sameEdge } from '../../../domain/board/edges';
import type { Edge, GridMap } from '../../../domain/board/GridMap';

/** One edge of a batch the game master made at the table, as it was and as it became. */
export type EdgeStep = { edge: EdgeAddress; before: Edge; after: Edge };

export const edgeKey = ({ axis, index }: EdgeAddress): string => `${axis}:${index}`;

/**
 * What putting `after` on every edge of a run changes in the map: each edge once, in the order the run
 * first took it, and none that is off the map or already is `after`.
 */
export function stepsOf(map: GridMap, run: readonly EdgeAddress[], after: Edge): EdgeStep[] {
  const seen = new Set<string>();
  const steps: EdgeStep[] = [];
  for (const edge of run) {
    const before = edgeAt(map, edge);
    if (before === null || seen.has(edgeKey(edge))) continue;
    seen.add(edgeKey(edge));
    if (!sameEdge(before, after)) steps.push({ edge, before, after });
  }
  return steps;
}

/** The changes that make a batch. */
export const forwardOf = (steps: readonly EdgeStep[]): EdgeChange[] =>
  steps.map(({ edge, after }) => ({ edge, to: after }));

/** The changes that give every edge of a batch back the edge it had: the batch undone. */
export const backwardOf = (steps: readonly EdgeStep[]): EdgeChange[] =>
  steps.map(({ edge, before }) => ({ edge, to: before }));

/** Whether every edge of a batch is still as the batch left it: only then can the batch be undone without undoing someone else's change. */
export const stillAsLeft = (map: GridMap, steps: readonly EdgeStep[]): boolean =>
  steps.every(({ edge, after }) => {
    const now = edgeAt(map, edge);
    return now !== null && sameEdge(now, after);
  });
