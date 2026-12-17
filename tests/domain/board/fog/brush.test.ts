import { describe, expect, test } from 'vitest';
import {
  addCells,
  BRUSH_SIZES,
  brushFootprint,
  cellsBetween,
  fogBatches,
  MAX_FOG_CELLS,
} from '../../../../src/domain/board/fog/brush';

const keys = (cells: readonly { x: number; y: number }[]) =>
  cells.map(({ x, y }) => `${x},${y}`).sort();

describe('brushFootprint', () => {
  test('is the square of the size around the cell, in rows from the top left', () => {
    expect(brushFootprint({ x: 4, y: 4 }, 1, 10, 10)).toStrictEqual([{ x: 4, y: 4 }]);
    expect(brushFootprint({ x: 4, y: 4 }, 3, 10, 10)).toHaveLength(9);
    expect(brushFootprint({ x: 4, y: 4 }, 3, 10, 10)[0]).toStrictEqual({ x: 3, y: 3 });
    expect(brushFootprint({ x: 4, y: 4 }, 5, 10, 10)).toHaveLength(25);
    expect(brushFootprint({ x: 4, y: 4 }, 5, 10, 10).at(-1)).toStrictEqual({ x: 6, y: 6 });
  });

  test('leaves out what is off the map, on every side', () => {
    expect(keys(brushFootprint({ x: 0, y: 0 }, 3, 10, 10))).toStrictEqual([
      '0,0',
      '0,1',
      '1,0',
      '1,1',
    ]);
    expect(keys(brushFootprint({ x: 9, y: 9 }, 3, 10, 10))).toStrictEqual([
      '8,8',
      '8,9',
      '9,8',
      '9,9',
    ]);
    expect(brushFootprint({ x: 4, y: 0 }, 3, 10, 10)).toHaveLength(6);
    expect(brushFootprint({ x: 0, y: 4 }, 3, 10, 10)).toHaveLength(6);
    expect(brushFootprint({ x: 9, y: 4 }, 3, 10, 10)).toHaveLength(6);
    expect(brushFootprint({ x: 4, y: 9 }, 3, 10, 10)).toHaveLength(6);
    expect(brushFootprint({ x: 3, y: 2 }, 5, 4, 3)).toHaveLength(9);
    expect(brushFootprint({ x: -3, y: 0 }, 1, 10, 10)).toStrictEqual([]);
  });

  test('has three sizes', () => {
    expect(BRUSH_SIZES).toStrictEqual([1, 3, 5]);
  });
});

describe('cellsBetween', () => {
  test('is the cell itself when the two are the same', () => {
    expect(cellsBetween({ x: 2, y: 3 }, { x: 2, y: 3 })).toStrictEqual([{ x: 2, y: 3 }]);
  });

  test('goes straight along a row, a column and a diagonal, whichever way', () => {
    expect(cellsBetween({ x: 1, y: 2 }, { x: 4, y: 2 })).toStrictEqual([
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 4, y: 2 },
    ]);
    expect(cellsBetween({ x: 3, y: 5 }, { x: 3, y: 3 })).toStrictEqual([
      { x: 3, y: 5 },
      { x: 3, y: 4 },
      { x: 3, y: 3 },
    ]);
    expect(cellsBetween({ x: 0, y: 0 }, { x: 2, y: 2 })).toStrictEqual([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
    ]);
  });

  test('takes the longer side as the number of steps, so no gap is left', () => {
    const line = cellsBetween({ x: 0, y: 0 }, { x: 6, y: 2 });
    expect(line).toHaveLength(7);
    expect(line[0]).toStrictEqual({ x: 0, y: 0 });
    expect(line.at(-1)).toStrictEqual({ x: 6, y: 2 });
    expect(line.map((cell) => cell.x)).toStrictEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(line.map((cell) => cell.y)).toStrictEqual([0, 0, 1, 1, 1, 2, 2]);
    expect(cellsBetween({ x: 0, y: 0 }, { x: 2, y: 6 }).map((cell) => cell.x)).toStrictEqual([
      0, 0, 1, 1, 1, 2, 2,
    ]);
  });
});

describe('addCells', () => {
  test('adds the cells it did not have, once each, after the ones it had', () => {
    expect(
      addCells(
        [{ x: 1, y: 1 }],
        [
          { x: 2, y: 1 },
          { x: 1, y: 1 },
          { x: 2, y: 1 },
          { x: 1, y: 2 },
        ],
      ),
    ).toStrictEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 1, y: 2 },
    ]);
  });

  test('tells (1, 11) from (11, 1)', () => {
    expect(addCells([{ x: 1, y: 11 }], [{ x: 11, y: 1 }])).toHaveLength(2);
  });

  test('does not change the list it is given', () => {
    const current = [{ x: 0, y: 0 }];
    addCells(current, [{ x: 1, y: 0 }]);
    expect(current).toHaveLength(1);
  });
});

describe('fogBatches', () => {
  const cells = (count: number) => Array.from({ length: count }, (_, x) => ({ x, y: 0 }));

  test('has no batch for no cells, and one for as many as a request takes', () => {
    expect(fogBatches([])).toStrictEqual([]);
    expect(fogBatches(cells(MAX_FOG_CELLS))).toHaveLength(1);
  });

  test('splits what does not fit, keeping the order and every cell', () => {
    const batches = fogBatches(cells(MAX_FOG_CELLS + 1));
    expect(batches.map((batch) => batch.length)).toStrictEqual([MAX_FOG_CELLS, 1]);
    expect(batches[1]).toStrictEqual([{ x: MAX_FOG_CELLS, y: 0 }]);
    expect(fogBatches(cells(2 * MAX_FOG_CELLS))).toHaveLength(2);
  });
});
