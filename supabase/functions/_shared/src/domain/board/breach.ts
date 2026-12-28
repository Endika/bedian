// Generated from src/domain/board/breach.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { cellsBesideEdge } from './doors.ts';
import { type Cell, type EdgeAddress, NO_EDGE } from './edges.ts';
import type { Diagonal, Edge, GridMap, Terrain } from './GridMap.ts';
import { gridLine } from './gridLine.ts';

/** 9 m: more than a wall, and less than a tunnel to another part of the map. */
const MAX_BREACH_CELLS = 6;

/**
 * The map with a hole from one cell to the other: neither walls, windows nor doors are left between
 * them, and solid rock becomes rubble. `wide` opens the cells at both sides too. Null when there is
 * nothing to break or it is too far.
 */
export function withBreach(map: GridMap, from: Cell, to: Cell, wide: boolean): GridMap | null {
  const across = Math.abs(to.x - from.x);
  const down = Math.abs(to.y - from.y);
  if (Math.max(across, down) > MAX_BREACH_CELLS) return null;
  const sides = wide ? [-1, 0, 1] : [0];
  const isInside = ({ x, y }: Cell) => x >= 0 && y >= 0 && x < map.width && y < map.height;
  const indexOf = ({ x, y }: Cell) => y * map.width + x;
  const opened = new Set(
    sides
      .flatMap((side) => {
        const beside = ({ x, y }: Cell): Cell =>
          // Stryker disable next-line ArithmeticOperator: equivalent, the sides are the same either way
          across >= down ? { x, y: y + side } : { x: x + side, y };
        return gridLine(beside(from), beside(to));
      })
      .filter(isInside)
      .map(indexOf),
  );
  let broken = false;
  const isWithin = (edge: EdgeAddress) =>
    cellsBesideEdge(map, edge).every((cell) => opened.has(indexOf(cell)));
  const without =
    (axis: 'horizontal' | 'vertical') =>
    (edge: Edge, index: number): Edge => {
      if (edge.kind === 'none' || !isWithin({ axis, index })) {
        return edge;
      }
      broken = true;
      return NO_EDGE;
    };
  const cleared =
    <T>(solid: (one: T) => boolean, left: T) =>
    (one: T, index: number): T => {
      if (!opened.has(index) || !solid(one)) return one;
      broken = true;
      return left;
    };
  const next: GridMap = {
    ...map,
    edges: {
      horizontal: map.edges.horizontal.map(without('horizontal')),
      // Stryker disable next-line StringLiteral: equivalent, any other axis is this one
      vertical: map.edges.vertical.map(without('vertical')),
    },
    diagonals: map.diagonals.map(cleared<Diagonal>((one) => one !== 'none', 'none')),
    terrain: map.terrain.map(cleared<Terrain>((one) => one === 'impassable', 'difficult')),
  };
  return broken ? next : null;
}
