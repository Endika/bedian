// Generated from src/domain/board/edges.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Edge, MapEdges } from './GridMap.ts';

export type Cell = { x: number; y: number };

export const NO_EDGE: Edge = { kind: 'none' };

const stateOf = (edge: Edge): string | null => ('state' in edge ? edge.state : null);

export const sameEdge = (a: Edge, b: Edge): boolean =>
  a.kind === b.kind && stateOf(a) === stateOf(b);

/** Horizontal edges: `height + 1` rows of `width`; the edge at row `y` is the top of cell row `y`. */
export const horizontalCount = (width: number, height: number): number => (height + 1) * width;

/** Vertical edges: `height` rows of `width + 1`; the edge at column `x` is the left of cell column `x`. */
export const verticalCount = (width: number, height: number): number => height * (width + 1);

export const horizontalIndex = (width: number, x: number, y: number): number => y * width + x;

export const verticalIndex = (width: number, x: number, y: number): number => y * (width + 1) + x;

export function emptyEdges(width: number, height: number): MapEdges {
  return {
    horizontal: Array.from({ length: horizontalCount(width, height) }, () => NO_EDGE),
    vertical: Array.from({ length: verticalCount(width, height) }, () => NO_EDGE),
  };
}

export type EdgeAddress = { axis: 'horizontal' | 'vertical'; index: number };

const inside = (width: number, height: number, { x, y }: Cell): boolean =>
  Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < width && y < height;

/**
 * The edge between two cells that share a side, or null when they do not (the same cell, a diagonal,
 * cells farther apart) or one of them is outside the map.
 */
export function edgeBetween(width: number, height: number, a: Cell, b: Cell): EdgeAddress | null {
  if (!inside(width, height, a) || !inside(width, height, b)) return null;
  if (a.y === b.y && Math.abs(a.x - b.x) === 1) {
    return { axis: 'vertical', index: verticalIndex(width, Math.max(a.x, b.x), a.y) };
  }
  if (a.x === b.x && Math.abs(a.y - b.y) === 1) {
    return { axis: 'horizontal', index: horizontalIndex(width, a.x, Math.max(a.y, b.y)) };
  }
  return null;
}
