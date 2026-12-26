import type { Cell } from '../../../domain/board/edges';

/** Indices are `y * width + x`. */
export const zoneCells = (cells: readonly number[], width: number): Cell[] =>
  cells.map((index) => ({ x: index % width, y: Math.floor(index / width) }));

export function anchorOf(cells: readonly number[], width: number): Cell {
  const sorted = [...cells].sort((a, b) => a - b);
  return zoneCells([sorted[Math.floor(sorted.length / 2)] as number], width)[0] as Cell;
}
