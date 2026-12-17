// Generated from src/domain/board/visibility/opacity.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { horizontalIndex, verticalIndex } from '../edges.ts';
import type { Edge, GridMap } from '../GridMap.ts';
import { propBoxesWhere } from '../props.ts';

/** Tiles along the side of a cell on the grid that sight is worked out on. */
export const SIGHT_SCALE = 4;

/**
 * The map on a finer grid of `scale` tiles to a cell side (an even number). Cell (x, y) is the
 * tile at its centre, `scale * x + scale / 2` by `scale * y + scale / 2`; the edge between two
 * cells is the line of `scale + 1` tiles that runs along it, ends included. A tile is opaque when
 * it is part of a sight-blocking edge, so a wall ends in a pillar of one tile, or of a diagonal wall
 * (a line of `scale + 1` tiles from corner to corner of its cell, ends included, so it is welded to the
 * pillars of the edges that meet it, and one tile wider so that the line has no gap at the vertex
 * where two of its tiles touch), or of a prop that blocks sight (every tile inside the rectangle of its
 * cells, its outline left open so that its sides can be seen), and the outer frame of the grid is always opaque. Around it lies a margin of opaque tiles wide enough that no sweep
 * can ever read beyond the array.
 */
export type Opacity = {
  scale: number;
  /** Tiles per row, the frame included: `scale * width + 1`. */
  columns: number;
  /** Tile rows, the frame included: `scale * height + 1`. */
  rows: number;
  /** Tiles of margin on every side. */
  pad: number;
  /** Tiles per row of `opaque`, the margin included. */
  stride: number;
  /** 1 where the tile blocks sight, by `(row + pad) * stride + column + pad`. */
  opaque: Uint8Array;
  /** The cells with a diagonal wall or a prop that blocks sight, as indices `y * width + x`: the centre of each is opaque, so sight reaches the cell only through a neighbour. */
  crossed: readonly number[];
};

/**
 * Walls, closed and locked doors and secret doors in any state block sight; windows and open doors
 * do not. Terrain never blocks sight, however impassable it is.
 */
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
