// Generated from src/domain/ambient/patrolRoute.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../board/edges.ts';

/** The most points a route has: the database repeats it. */
export const MAX_ROUTE_POINTS = 20;

const touches = (a: Cell, b: Cell): boolean =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1;

/**
 * The points of a route in the order a patrol walks them, as indices into the route, and then starts over. A
 * route whose last point touches its first goes round: 0, 1, ... n-1. Any other goes there and back: 0, 1, ...
 * n-1, n-2, ... 1, so that neither end is walked to twice in a row. A route of one point is a place to stand,
 * and one of two is there and back whichever way it is told.
 */
export function patrolCycle(route: readonly Cell[]): number[] {
  const indices = route.map((_, index) => index);
  const [first, last] = [route[0] as Cell, route[route.length - 1] as Cell];
  return touches(first, last) ? indices : [...indices, ...indices.slice(1, -1).reverse()];
}
