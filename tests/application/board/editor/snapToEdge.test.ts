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

  test('grabs the horizontal line beside the pointer', () => {
    expect(snapToEdge({ x: 100, y: 83 }, layout, tolerance)).toEqual(H(2, 2));
    expect(snapToEdge({ x: 100, y: 77 }, layout, tolerance)).toEqual(H(2, 2));
  });

  test('returns null in the middle of a cell', () => {
    expect(snapToEdge({ x: 100, y: 100 }, layout, tolerance)).toBeNull();
    expect(snapToEdge({ x: 60, y: 60 }, layout, tolerance)).toBeNull();
  });

  test('the tolerance is inclusive and one pixel more is out', () => {
    expect(snapToEdge({ x: 90, y: 60 }, layout, tolerance)).toEqual(V(2, 1));
    expect(snapToEdge({ x: 90.5, y: 60 }, layout, tolerance)).toBeNull();
    expect(snapToEdge({ x: 69.5, y: 100 }, layout, tolerance)).toBeNull();
    expect(snapToEdge({ x: 100, y: 69.5 }, layout, tolerance)).toBeNull();
    expect(snapToEdge({ x: 100, y: 90 }, layout, tolerance)).toEqual(H(2, 2));
  });

  test('near a corner the nearer line wins and a tie goes horizontal', () => {
    expect(snapToEdge({ x: 82, y: 86 }, layout, tolerance)).toEqual(V(2, 2));
    expect(snapToEdge({ x: 86, y: 82 }, layout, tolerance)).toEqual(H(2, 2));
    expect(snapToEdge({ x: 84, y: 84 }, layout, tolerance)).toEqual(H(2, 2));
  });

  test('a preferred axis settles a corner where both lines are in reach', () => {
    const corner = { x: 82, y: 86 };
    expect(snapToEdge(corner, layout, tolerance, 'horizontal')).toEqual(H(2, 2));
    expect(snapToEdge(corner, layout, tolerance, 'vertical')).toEqual(V(2, 2));
    expect(snapToEdge({ x: 100, y: 83 }, layout, tolerance, 'vertical')).toEqual(H(2, 2));
    expect(snapToEdge({ x: 83, y: 60 }, layout, tolerance, 'horizontal')).toEqual(V(2, 1));
  });

  test('picks the cell along the line by the other coordinate', () => {
    expect(snapToEdge({ x: 80, y: 39 }, layout, tolerance)).toEqual(V(2, 0));
    expect(snapToEdge({ x: 80, y: 41 }, layout, tolerance)).toEqual(V(2, 1));
    expect(snapToEdge({ x: 79, y: 100 }, layout, tolerance)).toEqual(V(2, 2));
    expect(snapToEdge({ x: 119, y: 80 }, layout, tolerance)).toEqual(H(2, 2));
    expect(snapToEdge({ x: 121, y: 80 }, layout, tolerance)).toEqual(H(3, 2));
  });

  test('reaches every edge of the outer border', () => {
    expect(snapToEdge({ x: 0, y: 20 }, layout, tolerance)).toEqual(V(0, 0));
    expect(snapToEdge({ x: 240, y: 20 }, layout, tolerance)).toEqual(V(6, 0));
    expect(snapToEdge({ x: 240, y: 159 }, layout, tolerance)).toEqual(V(6, 3));
    expect(snapToEdge({ x: 20, y: 0 }, layout, tolerance)).toEqual(H(0, 0));
    expect(snapToEdge({ x: 20, y: 160 }, layout, tolerance)).toEqual(H(0, 4));
    expect(snapToEdge({ x: 239, y: 160 }, layout, tolerance)).toEqual(H(5, 4));
  });

  test('accepts a pointer a little outside the map, up to the tolerance', () => {
    expect(snapToEdge({ x: -5, y: 20 }, layout, tolerance)).toEqual(V(0, 0));
    expect(snapToEdge({ x: -10, y: 20 }, layout, tolerance)).toEqual(V(0, 0));
    expect(snapToEdge({ x: 245, y: 20 }, layout, tolerance)).toEqual(V(6, 0));
    expect(snapToEdge({ x: 20, y: -5 }, layout, tolerance)).toEqual(H(0, 0));
    expect(snapToEdge({ x: 20, y: 165 }, layout, tolerance)).toEqual(H(0, 4));
    expect(snapToEdge({ x: -5, y: -5 }, layout, tolerance)).toEqual(H(0, 0));
  });

  test('is null farther out than the tolerance', () => {
    expect(snapToEdge({ x: -10.5, y: 20 }, layout, tolerance)).toBeNull();
    expect(snapToEdge({ x: 20, y: -10.5 }, layout, tolerance)).toBeNull();
    expect(snapToEdge({ x: 250.5, y: 20 }, layout, tolerance)).toBeNull();
    expect(snapToEdge({ x: 20, y: 170.5 }, layout, tolerance)).toBeNull();
    expect(snapToEdge({ x: 500, y: 500 }, layout, tolerance)).toBeNull();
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

  test('a horizontal drag runs along the horizontal line', () => {
    const run = edgesAlong({ x: 2, y: 80 }, { x: 238, y: 80 }, layout, tolerance);
    expect(run).toEqual([0, 1, 2, 3, 4, 5].map((x) => H(x, 2)));
  });

  test('a drag keeps to the direction it moves in at the corners', () => {
    const down = edgesAlong({ x: 83, y: 2 }, { x: 83, y: 158 }, layout, tolerance);
    expect(down).toEqual([V(2, 0), V(2, 1), V(2, 2), V(2, 3)]);
    const across = edgesAlong({ x: 2, y: 83 }, { x: 238, y: 83 }, layout, tolerance);
    expect(across).toEqual([0, 1, 2, 3, 4, 5].map((x) => H(x, 2)));
  });

  test('a fast jump does not skip edges in between', () => {
    expect(edgesAlong({ x: 1, y: 40 }, { x: 239, y: 40 }, layout, tolerance)).toHaveLength(6);
  });

  test('a point alone gives its edge, or nothing in a cell', () => {
    expect(edgesAlong({ x: 80, y: 60 }, { x: 80, y: 60 }, layout, tolerance)).toEqual([V(2, 1)]);
    expect(edgesAlong({ x: 100, y: 100 }, { x: 100, y: 100 }, layout, tolerance)).toEqual([]);
  });

  test('crossing lines at right angles grabs none, unless the axis is asked for', () => {
    const across = { x: 80, y: 60 };
    const end = { x: 160, y: 60 };
    expect(edgesAlong(across, end, layout, tolerance)).toEqual([]);
    expect(edgesAlong(across, end, layout, tolerance, 'vertical')).toEqual([
      V(2, 1),
      V(3, 1),
      V(4, 1),
    ]);
    expect(edgesAlong(across, end, layout, tolerance, 'horizontal')).toEqual([]);
  });

  test('a stroke that starts far outside is sampled along its whole length', () => {
    const run = edgesAlong({ x: -115, y: 40 }, { x: 115, y: 40 }, layout, tolerance);
    expect(run).toEqual([H(0, 1), H(1, 1), H(2, 1)]);
    const down = edgesAlong({ x: 80, y: -115 }, { x: 80, y: 115 }, layout, tolerance);
    expect(down).toEqual([V(2, 0), V(2, 1), V(2, 2)]);
  });

  test('an exact diagonal grabs no staircase of loose edges', () => {
    expect(edgesAlong({ x: 40, y: 40 }, { x: 200, y: 160 }, layout, tolerance)).toEqual([]);
    expect(edgesAlong({ x: 40, y: 40 }, { x: 160, y: 160 }, layout, tolerance)).toEqual([]);
  });

  test('does not repeat an edge in a row but a return trip does revisit it', () => {
    const there = edgesAlong({ x: 80, y: 20 }, { x: 80, y: 60 }, layout, tolerance);
    expect(there).toEqual([V(2, 0), V(2, 1)]);
    const back = edgesAlong({ x: 80, y: 60 }, { x: 80, y: 20 }, layout, tolerance);
    expect(back).toEqual([V(2, 1), V(2, 0)]);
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

  test('a point is one cell; off the map is none; leaving the map stops adding', () => {
    expect(cellsAlong({ x: 5, y: 5 }, { x: 5, y: 5 }, layout)).toEqual([{ x: 0, y: 0 }]);
    expect(cellsAlong({ x: -50, y: 5 }, { x: -50, y: 5 }, layout)).toEqual([]);
    expect(cellsAlong({ x: 200, y: 5 }, { x: 300, y: 5 }, layout)).toEqual([{ x: 5, y: 0 }]);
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

  test('a change in y alone also counts as a new cell', () => {
    expect(cellsAlong({ x: 5, y: 5 }, { x: 5, y: 85 }, layout)).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: 2 },
    ]);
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
