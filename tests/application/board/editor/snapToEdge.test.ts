import { describe, expect, test } from 'vitest';
import {
  AXIS_RATIO,
  cellAt,
  cellsAlong,
  dominantAxis,
  edgesAlong,
  SNAP_SHARE,
  snapToEdge,
  snapTolerance,
} from '../../../../src/application/board/editor/snapToEdge';
import { horizontalIndex, verticalIndex } from '../../../../src/domain/board/edges';

const layout = { width: 6, height: 4, cellPx: 40 };
const tolerance = 10;
const H = (x: number, y: number) => ({ axis: 'horizontal', index: horizontalIndex(6, x, y) });
const V = (x: number, y: number) => ({ axis: 'vertical', index: verticalIndex(6, x, y) });

describe('snapTolerance', () => {
  test('is a share of the cell', () => {
    expect(SNAP_SHARE).toBe(0.3);
    expect(snapTolerance(40)).toBeCloseTo(12);
  });
});

describe('snapToEdge', () => {
  test('grabs the vertical line beside the pointer', () => {
    expect(snapToEdge({ x: 83, y: 60 }, layout, tolerance)).toEqual(V(2, 1));
    expect(snapToEdge({ x: 77, y: 60 }, layout, tolerance)).toEqual(V(2, 1));
  });

  test('a preferred axis settles a corner where both lines are in reach', () => {
    const corner = { x: 82, y: 86 };
    expect(snapToEdge(corner, layout, tolerance, 'horizontal')).toEqual(H(2, 2));
    expect(snapToEdge(corner, layout, tolerance, 'vertical')).toEqual(V(2, 2));
    expect(snapToEdge({ x: 100, y: 83 }, layout, tolerance, 'vertical')).toEqual(H(2, 2));
    expect(snapToEdge({ x: 83, y: 60 }, layout, tolerance, 'horizontal')).toEqual(V(2, 1));
  });

  test('accepts a pointer a little outside the map, up to the tolerance', () => {
    expect(snapToEdge({ x: -5, y: 20 }, layout, tolerance)).toEqual(V(0, 0));
    expect(snapToEdge({ x: -10, y: 20 }, layout, tolerance)).toEqual(V(0, 0));
    expect(snapToEdge({ x: 245, y: 20 }, layout, tolerance)).toEqual(V(6, 0));
    expect(snapToEdge({ x: 20, y: -5 }, layout, tolerance)).toEqual(H(0, 0));
    expect(snapToEdge({ x: 20, y: 165 }, layout, tolerance)).toEqual(H(0, 4));
    expect(snapToEdge({ x: -5, y: -5 }, layout, tolerance)).toEqual(H(0, 0));
  });

  test('is null far outside the map even right on a grid line', () => {
    expect(snapToEdge({ x: -400, y: 20 }, layout, tolerance)).toBeNull();
    expect(snapToEdge({ x: 800, y: 20 }, layout, tolerance)).toBeNull();
    expect(snapToEdge({ x: 20, y: -400 }, layout, tolerance)).toBeNull();
    expect(snapToEdge({ x: 20, y: 800 }, layout, tolerance)).toBeNull();
  });

  test('the tolerance past the border is inclusive on every side', () => {
    expect(snapToEdge({ x: 250, y: 20 }, layout, tolerance)).toEqual(V(6, 0));
    expect(snapToEdge({ x: 20, y: 170 }, layout, tolerance)).toEqual(H(0, 4));
    expect(snapToEdge({ x: 20, y: -10 }, layout, tolerance)).toEqual(H(0, 0));
  });

  test('past the last cell a line still belongs to the last cell', () => {
    expect(snapToEdge({ x: 245, y: 160 }, layout, tolerance)).toEqual(H(5, 4));
    expect(snapToEdge({ x: 80, y: 165 }, layout, tolerance)).toEqual(V(2, 3));
  });
});

describe('edgesAlong', () => {
  test('a drag along a grid line paints a run of edges', () => {
    const run = edgesAlong({ x: 80, y: 3 }, { x: 80, y: 157 }, layout, tolerance);
    expect(run).toEqual([V(2, 0), V(2, 1), V(2, 2), V(2, 3)]);
  });

  test('a drag keeps to the direction it moves in at the corners', () => {
    const down = edgesAlong({ x: 83, y: 2 }, { x: 83, y: 158 }, layout, tolerance);
    expect(down).toEqual([V(2, 0), V(2, 1), V(2, 2), V(2, 3)]);
    const across = edgesAlong({ x: 2, y: 83 }, { x: 238, y: 83 }, layout, tolerance);
    expect(across).toEqual([0, 1, 2, 3, 4, 5].map((x) => H(x, 2)));
  });

  test('a point alone gives its edge, or nothing in a cell', () => {
    expect(edgesAlong({ x: 80, y: 60 }, { x: 80, y: 60 }, layout, tolerance)).toEqual([V(2, 1)]);
    expect(edgesAlong({ x: 100, y: 100 }, { x: 100, y: 100 }, layout, tolerance)).toEqual([]);
  });

  test('an exact diagonal grabs no staircase of loose edges', () => {
    expect(edgesAlong({ x: 40, y: 40 }, { x: 200, y: 160 }, layout, tolerance)).toEqual([]);
    expect(edgesAlong({ x: 40, y: 40 }, { x: 160, y: 160 }, layout, tolerance)).toEqual([]);
  });
});

describe('cellAt', () => {
  test('finds the cell under a point and none outside', () => {
    expect(cellAt({ x: 0, y: 0 }, layout)).toEqual({ x: 0, y: 0 });
    expect(cellAt({ x: 39.9, y: 39.9 }, layout)).toEqual({ x: 0, y: 0 });
    expect(cellAt({ x: 40, y: 40 }, layout)).toEqual({ x: 1, y: 1 });
    expect(cellAt({ x: 239.9, y: 159.9 }, layout)).toEqual({ x: 5, y: 3 });
    expect(cellAt({ x: -0.1, y: 10 }, layout)).toBeNull();
    expect(cellAt({ x: 10, y: -0.1 }, layout)).toBeNull();
    expect(cellAt({ x: 240, y: 10 }, layout)).toBeNull();
    expect(cellAt({ x: 10, y: 160 }, layout)).toBeNull();
  });
});

describe('cellsAlong', () => {
  test('lists the cells a stroke crosses in order', () => {
    expect(cellsAlong({ x: 5, y: 5 }, { x: 125, y: 5 }, layout)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
    ]);
  });

  test('a stroke is sampled finely whatever the size of the cell', () => {
    const tiny = { width: 6, height: 4, cellPx: 0.2 };
    const cells = cellsAlong({ x: 0.05, y: 0.05 }, { x: 1.15, y: 0.05 }, tiny);
    expect(cells.map((cell) => cell.x)).toEqual([0, 1, 2, 3, 4, 5]);
    const far = cellsAlong({ x: -115, y: 5 }, { x: 115, y: 5 }, layout);
    expect(far.map((cell) => cell.x)).toEqual([0, 1, 2]);
    const down = cellsAlong({ x: 5, y: -115 }, { x: 5, y: 115 }, layout);
    expect(down.map((cell) => cell.y)).toEqual([0, 1, 2]);
  });
});

describe('dominantAxis', () => {
  test('is the axis the movement runs along, null when too diagonal', () => {
    expect(AXIS_RATIO).toBe(1.5);
    const from = { x: 10, y: 10 };
    expect(dominantAxis(from, { x: 70, y: 10 })).toBe('horizontal');
    expect(dominantAxis(from, { x: 10, y: 70 })).toBe('vertical');
    expect(dominantAxis(from, { x: -50, y: 10 })).toBe('horizontal');
    expect(dominantAxis(from, { x: 10, y: -50 })).toBe('vertical');
    expect(dominantAxis(from, { x: 70, y: 70 })).toBeNull();
    expect(dominantAxis(from, { x: 70, y: 55 })).toBeNull();
    expect(dominantAxis(from, { x: 70, y: 40 })).toBe('horizontal');
    expect(dominantAxis(from, { x: 70, y: 30 })).toBe('horizontal');
    expect(dominantAxis(from, { x: 55, y: 70 })).toBeNull();
    expect(dominantAxis(from, { x: 40, y: 70 })).toBe('vertical');
    expect(dominantAxis(from, { x: 30, y: 70 })).toBe('vertical');
    expect(dominantAxis(from, from)).toBeNull();
  });
});

describe('snapToEdge with bad input', () => {
  test('a pointer position that is not a number grabs nothing', () => {
    expect(snapToEdge({ x: Number.NaN, y: 20 }, layout, tolerance)).toBeNull();
    expect(snapToEdge({ x: 80, y: Number.NaN }, layout, tolerance)).toBeNull();
    expect(snapToEdge({ x: Number.POSITIVE_INFINITY, y: 20 }, layout, tolerance)).toBeNull();
    expect(snapToEdge({ x: 20, y: Number.NEGATIVE_INFINITY }, layout, tolerance)).toBeNull();
  });
});
