// Generated from src/domain/board/visibility/opacity.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { horizontalIndex, verticalIndex } from '../edges.ts';
import type { Edge, GridMap } from '../GridMap.ts';
import { propBoxesWhere } from '../props.ts';

export const SIGHT_SCALE = 4;

/**
 * A finer grid of `scale` (even) tiles per cell side: cell (x, y) is centred at tile `scale * x +
 * scale / 2`, and the edge between two cells is a line of `scale + 1` tiles, ends included. A
 * diagonal wall is welded to the pillars and two tiles thick, so it has no gap. A blocking prop
 * leaves its outline open so its sides can be seen. The outer frame is opaque, inside a margin wide
 * enough that no sweep reads past the array.
 */
export type Opacity = {
  scale: number;
  columns: number;
  rows: number;
  pad: number;
  stride: number;
  /** 1 where sight is blocked, by `(row + pad) * stride + column + pad`. */
  opaque: Uint8Array;
  /**
   * Indices `y * width + x` of cells with a diagonal wall or blocking prop: their centre is opaque,
   * so they are seen only through a neighbour.
   */
  crossed: readonly number[];
};

export const blocksSight = (edge: Edge): boolean =>
  edge.kind === 'wall' ||
  edge.kind === 'secretDoor' ||
  (edge.kind === 'door' && edge.state !== 'open');

export function buildOpacity(map: GridMap, scale: number): Opacity {
  const { width, height } = map;
  const columns = scale * width + 1;
  const rows = scale * height + 1;
  const pad = Math.max(columns, rows);
  const stride = columns + 2 * pad;
  const opaque = new Uint8Array(stride * (rows + 2 * pad)).fill(1);
  const at = (x: number, y: number): number => (y + pad) * stride + x + pad;
  for (let y = 1; y < rows - 1; y++) opaque.fill(0, at(1, y), at(columns - 1, y));
  // The edge of the map is opaque already, so its last row and column of edges change nothing.
  // Stryker disable next-line EqualityOperator: equivalent, see above
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x < width; x++) {
      if (blocksSight(map.edges.horizontal[horizontalIndex(width, x, y)] as Edge)) {
        opaque.fill(1, at(scale * x, scale * y), at(scale * x + scale + 1, scale * y));
      }
    }
  }
  for (let y = 0; y < height; y++) {
    // Stryker disable next-line EqualityOperator: equivalent, the edge of the map is opaque already
    for (let x = 0; x <= width; x++) {
      if (blocksSight(map.edges.vertical[verticalIndex(width, x, y)] as Edge)) {
        for (let tile = 0; tile <= scale; tile++) opaque[at(scale * x, scale * y + tile)] = 1;
      }
    }
  }
  const crossed: number[] = [];
  map.diagonals.forEach((diagonal, index) => {
    if (diagonal === 'none') return;
    crossed.push(index);
    const left = scale * (index % width);
    const top = scale * Math.floor(index / width);
    for (let tile = 0; tile <= scale; tile++) {
      const y = diagonal === 'backslash' ? top + tile : top + scale - tile;
      opaque[at(left + tile, y)] = 1;
      if (tile < scale) opaque[at(left + tile + 1, y)] = 1;
    }
  });
  for (const box of propBoxesWhere(map, 'blocksSight')) {
    for (let y = scale * box.y + 1; y < scale * (box.y + box.height); y++) {
      opaque.fill(1, at(scale * box.x + 1, y), at(scale * (box.x + box.width), y));
    }
    for (let y = box.y; y < box.y + box.height; y++) {
      for (let x = box.x; x < box.x + box.width; x++) crossed.push(y * width + x);
    }
  }
  return { scale, columns, rows, pad, stride, opaque, crossed };
}
