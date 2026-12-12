// Generated from src/domain/board/visibility/shadowcast.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../edges.ts';
import type { Opacity } from './opacity.ts';

/** The column of the first tile of a row that its start slope reaches: the product rounded, ties up. */
const firstColumn = (depth: number, num: number, den: number): number =>
  Math.floor((2 * depth * num + den) / (2 * den));

/** The column of the last tile of a row that its end slope reaches: the product rounded, ties down. */
const lastColumn = (depth: number, num: number, den: number): number =>
  Math.ceil((2 * depth * num - den) / (2 * den));

/**
 * The eight octants: how far along x and y one tile across and one tile out lead (`across` is
 * the step along the row of a scan, `out` the step from one row to the next).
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
 * The cells that can be seen from the centre of `origin`, as 1s in an array by `y * width + x`
 * (the origin included), by symmetric shadowcasting (Albert Ford) on the finer grid of `Opacity`,
 * in eight octants each swept at slopes from 0 to 1. Slopes are exact fractions. A cell is seen
 * when the line between the two centres is clear of the walls, so if one cell sees another, the
 * other sees it back. The sweep stops `maxCells` cells out: nothing farther is needed.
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
  return seen;
}
