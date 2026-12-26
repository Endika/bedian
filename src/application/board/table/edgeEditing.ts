import { edgeAt } from '../../../domain/board/doors';
import type { EdgeChange } from '../../../domain/board/edgeChanges';
import { type EdgeAddress, sameEdge } from '../../../domain/board/edges';
import type { Edge, GridMap } from '../../../domain/board/GridMap';

export type EdgeStep = { edge: EdgeAddress; before: Edge; after: Edge };

export const edgeKey = ({ axis, index }: EdgeAddress): string => `${axis}:${index}`;

/** Each edge once; off-map and unchanged ones are left out. */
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

export const forwardOf = (steps: readonly EdgeStep[]): EdgeChange[] =>
  steps.map(({ edge, after }) => ({ edge, to: after }));

export const backwardOf = (steps: readonly EdgeStep[]): EdgeChange[] =>
  steps.map(({ edge, before }) => ({ edge, to: before }));

/** Only then can the batch be undone without undoing someone else's change. */
export const stillAsLeft = (map: GridMap, steps: readonly EdgeStep[]): boolean =>
  steps.every(({ edge, after }) => {
    const now = edgeAt(map, edge);
    return now !== null && sameEdge(now, after);
  });
