import { type Cell, horizontalIndex, verticalIndex } from '../../../../src/domain/board/edges';
import type { GridMap } from '../../../../src/domain/board/GridMap';
import { blocksSight } from '../../../../src/domain/board/visibility/opacity';

const blockedH = (map: GridMap, x: number, y: number): boolean =>
  x >= 0 &&
  x < map.width &&
  y >= 0 &&
  y <= map.height &&
  blocksSight(map.edges.horizontal[horizontalIndex(map.width, x, y)] ?? { kind: 'none' });

const blockedV = (map: GridMap, x: number, y: number): boolean =>
  x >= 0 &&
  x <= map.width &&
  y >= 0 &&
  y < map.height &&
  blocksSight(map.edges.vertical[verticalIndex(map.width, x, y)] ?? { kind: 'none' });

/**
 * The brute-force reference (V3): the sight-blocking edges that the straight line between the
 * centres of two cells crosses. Walking the supercover of the line, a crossing in the middle of
 * a side meets that one edge; a line through a corner meets the four edges that end there, since a
 * wall that the line touches blocks it. Exact: every position is an integer or a ratio of two.
 */
export function blockingEdgesOnLine(map: GridMap, from: Cell, to: Cell): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let blocking = 0;
  for (let step = 0; step < Math.abs(dx); step++) {
    const line = dx > 0 ? from.x + 1 + step : from.x - step;
    const twiceY = (2 * from.y + 1) * dx + (2 * line - 2 * from.x - 1) * dy;
    const y = twiceY / (2 * dx);
    if (Number.isInteger(y)) {
      blocking += [
        blockedV(map, line, y - 1),
        blockedV(map, line, y),
        blockedH(map, line - 1, y),
        blockedH(map, line, y),
      ].filter(Boolean).length;
    } else if (blockedV(map, line, Math.floor(y))) blocking++;
  }
  for (let step = 0; step < Math.abs(dy); step++) {
    const line = dy > 0 ? from.y + 1 + step : from.y - step;
    const twiceX = (2 * from.x + 1) * dy + (2 * line - 2 * from.y - 1) * dx;
    const x = twiceX / (2 * dy);
    if (Number.isInteger(x)) {
      blocking += [
        blockedH(map, x - 1, line),
        blockedH(map, x, line),
        blockedV(map, x, line - 1),
        blockedV(map, x, line),
      ].filter(Boolean).length;
    } else if (blockedH(map, Math.floor(x), line)) blocking++;
  }
  return blocking;
}

type Point = readonly [number, number];

/**
 * The tiles of the finer grid (`scale` tiles to a cell side) that block sight, as their centres:
 * each blocking edge as a line of `scale + 1` tiles, the corners at its two ends included.
 */
export function pillars(map: GridMap, scale: number): Point[] {
  const found = new Map<string, Point>();
  const add = (x: number, y: number) => found.set(`${x},${y}`, [x, y]);
  for (let y = 0; y <= map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (blockedH(map, x, y))
        for (let tile = 0; tile <= scale; tile++) add(scale * x + tile, scale * y);
    }
  }
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x <= map.width; x++) {
      if (blockedV(map, x, y))
        for (let tile = 0; tile <= scale; tile++) add(scale * x, scale * y + tile);
    }
  }
  return [...found.values()];
}

/** Whether the closed segment from `from` to `to` touches the diamond of half a tile around `centre`. */
function touchesDiamond(from: Point, to: Point, centre: Point): boolean {
  const [fromX, fromY] = from;
  const [cx, cy] = centre;
  const dx = to[0] - fromX;
  const dy = to[1] - fromY;
  const reach = (x: number, y: number): boolean => 2 * (Math.abs(x - cx) + Math.abs(y - cy)) <= 1;
  if (reach(fromX, fromY) || reach(to[0], to[1])) return true;
  // The distance to the centre is piecewise linear along the segment, so its least value is at an
  // end or where the segment crosses the row or the column of the centre.
  const alongX = dx === 0 ? Number.NaN : (cx - fromX) / dx;
  const alongY = dy === 0 ? Number.NaN : (cy - fromY) / dy;
  const crossesColumn =
    alongX >= 0 &&
    alongX <= 1 &&
    2 * Math.abs((fromY - cy) * dx + (cx - fromX) * dy) <= Math.abs(dx);
  const crossesRow =
    alongY >= 0 &&
    alongY <= 1 &&
    2 * Math.abs((fromX - cx) * dy + (cy - fromY) * dx) <= Math.abs(dy);
  return crossesColumn || crossesRow;
}

/**
 * The thick-wall reference: the centre-to-centre line touches none of the diamonds that fill half
 * a tile around each pillar. Shadowcasting sees every cell this does, and never one that V3 does not.
 */
export function clearOfPillars(
  tiles: readonly Point[],
  from: Cell,
  to: Cell,
  scale: number,
): boolean {
  const start: Point = [scale * from.x + scale / 2, scale * from.y + scale / 2];
  const end: Point = [scale * to.x + scale / 2, scale * to.y + scale / 2];
  const lowX = Math.min(start[0], end[0]) - 1;
  const highX = Math.max(start[0], end[0]) + 1;
  const lowY = Math.min(start[1], end[1]) - 1;
  const highY = Math.max(start[1], end[1]) + 1;
  return !tiles.some(
    (tile) =>
      tile[0] >= lowX &&
      tile[0] <= highX &&
      tile[1] >= lowY &&
      tile[1] <= highY &&
      touchesDiamond(start, end, tile),
  );
}
