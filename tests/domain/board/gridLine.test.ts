import { describe, expect, it } from 'vitest';
import type { Cell } from '../../../src/domain/board/edges';
import { gridLine } from '../../../src/domain/board/gridLine';
import { seededRng } from '../../../src/domain/shared/seededRng';

const key = ({ x, y }: Cell): string => `${x},${y}`;
const keys = (cells: readonly Cell[]): string[] => cells.map(key);
const sorted = (cells: readonly Cell[]): string[] => keys(cells).sort();

describe('gridLine', () => {
  it.each([
    ['a single cell', { x: 2, y: 3 }, { x: 2, y: 3 }, ['2,3']],
    ['along a row to the right', { x: 1, y: 2 }, { x: 4, y: 2 }, ['1,2', '2,2', '3,2', '4,2']],
    ['along a row to the left', { x: 4, y: 2 }, { x: 1, y: 2 }, ['4,2', '3,2', '2,2', '1,2']],
    ['down a column', { x: 0, y: 0 }, { x: 0, y: 3 }, ['0,0', '0,1', '0,2', '0,3']],
    ['up a column', { x: 0, y: 3 }, { x: 0, y: 0 }, ['0,3', '0,2', '0,1', '0,0']],
    [
      'a clean diagonal, touching both cells at every corner',
      { x: 0, y: 0 },
      { x: 2, y: 2 },
      ['0,0', '1,0', '0,1', '1,1', '2,1', '1,2', '2,2'],
    ],
    ['an up and left diagonal', { x: 2, y: 2 }, { x: 1, y: 1 }, ['2,2', '1,2', '2,1', '1,1']],
    ['a shallow slope', { x: 0, y: 0 }, { x: 4, y: 1 }, ['0,0', '1,0', '2,0', '2,1', '3,1', '4,1']],
    ['a steep slope', { x: 0, y: 0 }, { x: 1, y: 4 }, ['0,0', '0,1', '0,2', '1,2', '1,3', '1,4']],
    [
      'a knight move, crossing a side before a corner',
      { x: 0, y: 0 },
      { x: 2, y: 1 },
      ['0,0', '1,0', '1,1', '2,1'],
    ],
  ] satisfies [string, Cell, Cell, string[]][])('draws %s', (_name, from, to, expected) => {
    expect(keys(gridLine(from, to))).toEqual(expected);
  });

  it('is symmetric, starts and ends on its cells, steps to a neighbour and is 4-connected as a set, for random segments', () => {
    const rng = seededRng(2026);
    for (let run = 0; run < 400; run++) {
      const from = { x: rng.nextInt(-5, 30), y: rng.nextInt(-5, 30) };
      const to = { x: rng.nextInt(-5, 30), y: rng.nextInt(-5, 30) };
      const line = gridLine(from, to);
      expect(line[0]).toEqual(from);
      expect(line.at(-1)).toEqual(to);
      expect(sorted(gridLine(to, from))).toEqual(sorted(line));
      expect(keys(gridLine(from, to))).toEqual(keys(line));
      for (const [index, cell] of line.slice(1).entries()) {
        const before = line[index] as Cell;
        expect(Math.max(Math.abs(cell.x - before.x), Math.abs(cell.y - before.y))).toBe(1);
      }
      expect(fourConnectedPieces(line)).toBe(1);
      expect(new Set(keys(line)).size).toBe(line.length);
    }
  });
});

/** How many pieces the cells form when only shared sides join them. */
function fourConnectedPieces(cells: readonly Cell[]): number {
  const left = new Set(keys(cells));
  let pieces = 0;
  for (const start of cells) {
    if (!left.delete(key(start))) continue;
    pieces++;
    const queue = [start];
    for (const { x, y } of queue) {
      for (const next of [
        { x: x + 1, y },
        { x: x - 1, y },
        { x, y: y + 1 },
        { x, y: y - 1 },
      ]) {
        if (left.delete(key(next))) queue.push(next);
      }
    }
  }
  return pieces;
}
