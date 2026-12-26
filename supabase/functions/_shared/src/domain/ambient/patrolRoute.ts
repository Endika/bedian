// Generated from src/domain/ambient/patrolRoute.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../board/edges.ts';

/** The database enforces it too. */
export const MAX_ROUTE_POINTS = 20;

const touches = (a: Cell, b: Cell): boolean =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1;

/**
 * Indices into the route, repeated as a cycle. A route whose last point touches its first goes
 * round; any other goes there and back, without walking to either end twice in a row.
 */
export function patrolCycle(route: readonly Cell[]): number[] {
  const indices = route.map((_, index) => index);
  const [first, last] = [route[0] as Cell, route[route.length - 1] as Cell];
  return touches(first, last) ? indices : [...indices, ...indices.slice(1, -1).reverse()];
}
