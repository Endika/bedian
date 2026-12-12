// Generated from src/domain/board/findPath.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { MovementPolicy } from '../mechanics/MovementPolicy.ts';
import type { Cell } from './edges.ts';
import { fitsAt } from './footprint.ts';
import type { GridMap, MapToken } from './GridMap.ts';
import { buildWorld, canStopAt, checkStep, type MoveContext } from './moveStep.ts';

export type Route = { path: Cell[]; cost: number };

const DIRECTIONS: readonly Cell[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
  { x: -1, y: -1 },
];

export type Entry = { f: number; h: number; g: number; index: number };

const before = (a: Entry, b: Entry): boolean => a.f < b.f || (a.f === b.f && a.h < b.h);

/** A binary min-heap ordered by `before`. */
export class Frontier {
  private readonly items: Entry[] = [];

  get size(): number {
    return this.items.length;
  }

  push(entry: Entry): void {
    this.items.push(entry);
    let child = this.items.length - 1;
    while (child > 0) {
      const parent = (child - 1) >> 1;
      if (!before(this.items[child] as Entry, this.items[parent] as Entry)) break;
      this.swap(child, parent);
      child = parent;
    }
  }

  pop(): Entry {
    const top = this.items[0] as Entry;
    const last = this.items.pop() as Entry;
    if (this.items.length > 0) {
      this.items[0] = last;
      let parent = 0;
      for (;;) {
        const left = 2 * parent + 1;
        const right = left + 1;
        let best = parent;
        if (
          left < this.items.length &&
          before(this.items[left] as Entry, this.items[best] as Entry)
        )
          best = left;
        if (
          right < this.items.length &&
          before(this.items[right] as Entry, this.items[best] as Entry)
        )
          best = right;
        if (best === parent) break;
        this.swap(parent, best);
        parent = best;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    [this.items[a], this.items[b]] = [this.items[b] as Entry, this.items[a] as Entry];
  }
}

/**
 * The cheapest legal route for `token` to stop on `goal`, or null when there is none. It ignores
 * the movement left, so the caller can show a route that is too long; check it with `validateMove`.
 * A* over top left cells, with the cheapest possible step times the king-move distance as the
 * estimate (it never overestimates, so the route is the cheapest). Ties go to the entry closer to
 * the goal, neighbours are tried in a fixed order and the heap is deterministic, so the same input
 * always gives the same route. A goal that is off the map, cannot be crossed or is taken is refused
 * without searching.
 */
export function findPath(
  map: GridMap,
  token: MapToken,
  goal: Cell,
  policy: MovementPolicy,
  context: MoveContext,
): Route | null {
  const start = { x: token.x, y: token.y };
  if (!fitsAt(map, token.size, start) || !fitsAt(map, token.size, goal)) return null;
  if (goal.x === start.x && goal.y === start.y) return { path: [], cost: 0 };
  const world = buildWorld(map, token, policy, context);
  if (!canStopAt(world, goal)) return null;
  const cheapest = policy.cheapestStepFeet(map.cellFeet);
  const estimate = (x: number, y: number): number =>
    Math.max(Math.abs(goal.x - x), Math.abs(goal.y - y)) * cheapest;
  const indexOf = (x: number, y: number): number => y * map.width + x;
  const cost = new Float64Array(map.width * map.height).fill(Number.POSITIVE_INFINITY);
  const parent = new Int32Array(cost.length).fill(-1);
  const first = indexOf(start.x, start.y);
  cost[first] = 0;
  const frontier = new Frontier();
  const distance = estimate(start.x, start.y);
  frontier.push({ f: distance, h: distance, g: 0, index: first });

  while (frontier.size > 0) {
    const { g, index } = frontier.pop();
    // Stryker disable next-line ConditionalExpression,EqualityOperator: a stale entry relaxes nothing, so skipping it only saves work
    if (g > (cost[index] as number)) continue;
    const at = { x: index % map.width, y: Math.floor(index / map.width) };
    if (at.x === goal.x && at.y === goal.y)
      return { path: routeTo(parent, index, map.width), cost: g };
    for (const { x: dx, y: dy } of DIRECTIONS) {
      const to = { x: at.x + dx, y: at.y + dy };
      // canStopAt has cleared the goal, so no step ends on somebody
      const step = checkStep(world, at, to, false);
      if (!step.ok) continue;
      const next = indexOf(to.x, to.y);
      const total = g + step.feet;
      if (total >= (cost[next] as number)) continue;
      cost[next] = total;
      parent[next] = index;
      const left = estimate(to.x, to.y);
      frontier.push({ f: total + left, h: left, g: total, index: next });
    }
  }
  return null;
}

function routeTo(parent: Int32Array, end: number, width: number): Cell[] {
  const path: Cell[] = [];
  for (let at = end; parent[at] !== -1; at = parent[at] as number) {
    path.push({ x: at % width, y: Math.floor(at / width) });
  }
  return path.reverse();
}
