// Generated from src/domain/board/visibility/shadowcast.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../edges.ts';
import type { Opacity } from './opacity.ts';

/** The product rounded, ties up. */
const firstColumn = (depth: number, num: number, den: number): number =>
  Math.floor((2 * depth * num + den) / (2 * den));

/** The product rounded, ties down. */
const lastColumn = (depth: number, num: number, den: number): number =>
  Math.ceil((2 * depth * num - den) / (2 * den));

/**
 * `[acrossX, acrossY, outX, outY]`: a step along the row of a scan, and from one row to the next.
 */
const OCTANTS: readonly (readonly [number, number, number, number])[] = [
  [1, 0, 0, -1],
  [-1, 0, 0, -1],
  [1, 0, 0, 1],
  [-1, 0, 0, 1],
  [0, 1, 1, 0],
  [0, -1, 1, 0],
  [0, 1, -1, 0],
  [0, -1, -1, 0],
];

/**
 * Symmetric shadowcasting (Albert Ford) on the grid of `Opacity`, with exact fraction slopes: if
 * one cell sees another, it is seen back. 1s by `y * width + x`, origin included.
 */
export function shadowcast(
  opacity: Opacity,
  origin: Cell,
  maxCells = Number.POSITIVE_INFINITY,
): Uint8Array {
  const { scale, columns, rows, pad, stride, opaque } = opacity;
  const half = scale / 2;
  const mask = scale - 1;
  const shift = Math.log2(scale);
  const width = (columns - 1) / scale;
  const seen = new Uint8Array(width * ((rows - 1) / scale));
  const centreX = scale * origin.x + half;
  const centreY = scale * origin.y + half;
  const maxDepth = maxCells * scale;
  seen[origin.y * width + origin.x] = 1;

  for (const [acrossX, acrossY, outX, outY] of OCTANTS) {
    const scan = (
      depth: number,
      startNum: number,
      startDen: number,
      endNum: number,
      endDen: number,
    ) => {
      if (depth > maxDepth) return;
      const nextDepth = depth + 1;
      let afterWall = false;
      let afterFloor = false;
      let slopeNum = startNum;
      let slopeDen = startDen;
      const last = lastColumn(depth, endNum, endDen);
      for (let column = firstColumn(depth, slopeNum, slopeDen); column <= last; column++) {
        // Stryker disable next-line ArithmeticOperator: the eight octants are reflections of one another, so reflecting all of them changes nothing
        const x = centreX + column * acrossX + depth * outX;
        // Stryker disable next-line ArithmeticOperator: the eight octants are reflections of one another, so reflecting all of them changes nothing
        const y = centreY + column * acrossY + depth * outY;
        const wall = opaque[(y + pad) * stride + x + pad] === 1;
        if (
          !wall &&
          column * slopeDen >= depth * slopeNum &&
          column * endDen <= depth * endNum &&
          (x & mask) === half &&
          (y & mask) === half
        ) {
          seen[(y >> shift) * width + (x >> shift)] = 1;
        }
        if (wall) {
          if (afterFloor) scan(nextDepth, slopeNum, slopeDen, 2 * column - 1, 2 * depth);
        } else if (afterWall) {
          slopeNum = 2 * column - 1;
          slopeDen = 2 * depth;
        }
        afterWall = wall;
        afterFloor = !wall;
      }
      if (afterFloor) scan(nextDepth, slopeNum, slopeDen, endNum, endDen);
    };
    scan(1, 0, 1, 1, 1);
  }
  revealCrossed(opacity, seen);
  return seen;
}

const SIDES = [
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
] as const;

/**
 * An opaque centre is never marked by the sweep: such a cell is seen when a neighbour is, through
 * an open shared side. Needs a scale of 4 or more.
 */
function revealCrossed(
  { scale, columns, pad, stride, opaque, crossed }: Opacity,
  seen: Uint8Array,
) {
  const half = scale / 2;
  const width = (columns - 1) / scale;
  const reached = (index: number): boolean =>
    SIDES.some(({ dx, dy }) => {
      const x = index % width;
      const y = Math.floor(index / width);
      const tileX = scale * x + half + dx * half;
      const tileY = scale * y + half + dy * half;
      return (
        opaque[(tileY + pad) * stride + tileX + pad] === 0 && seen[(y + dy) * width + x + dx] === 1
      );
    });
  for (const index of crossed.filter(reached)) seen[index] = 1;
}
