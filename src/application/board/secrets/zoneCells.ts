import type { Cell } from '../../../domain/board/edges';

/** The cells of a zone, from the indices `y * width + x` it is stored with. */
export const zoneCells = (cells: readonly number[], width: number): Cell[] =>
  cells.map((index) => ({ x: index % width, y: Math.floor(index / width) }));

/** The cell a zone is marked and looked at by: the middle one in reading order. */
export function anchorOf(cells: readonly number[], width: number): Cell {
  const sorted = [...cells].sort((a, b) => a - b);
  return zoneCells([sorted[Math.floor(sorted.length / 2)] as number], width)[0] as Cell;
}
