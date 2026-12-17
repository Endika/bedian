import { describe, expect, it } from 'vitest';
import { cellRun, discCells, lineEdges, ringEdges } from '../../../src/domain/board/edgeShapes';
import type { EdgeAddress } from '../../../src/domain/board/edges';

/** The edges as picture: `H x,y` is the top of cell (x, y) and `V x,y` the left of it. */
const drawn = (edges: EdgeAddress[], width: number): string[] =>
  edges.map(({ axis, index }) =>
    axis === 'horizontal'
      ? `H ${index % width},${Math.floor(index / width)}`
      : `V ${index % (width + 1)},${Math.floor(index / (width + 1))}`,
  );

const line = (ax: number, ay: number, bx: number, by: number, width = 10, height = 10): string[] =>
  drawn(lineEdges({ x: ax, y: ay }, { x: bx, y: by }, width, height), width);

describe('lineEdges', () => {
  it('goes along a horizontal line', () => {
    expect(line(1, 2, 4, 2)).toEqual(['H 1,2', 'H 2,2', 'H 3,2']);
  });

  it('goes along a vertical line, from its upper end', () => {
    expect(line(3, 5, 3, 2)).toEqual(['V 3,2', 'V 3,3', 'V 3,4']);
  });

  it('is a staircase of single steps at 45 degrees, sideways first', () => {
    expect(line(0, 0, 3, 3)).toEqual(['H 0,0', 'V 1,0', 'H 1,1', 'V 2,1', 'H 2,2', 'V 3,2']);
  });

  it('rises to the right at 45 degrees', () => {
    expect(line(0, 3, 3, 0)).toEqual(['H 0,3', 'V 1,2', 'H 1,2', 'V 2,1', 'H 2,1', 'V 3,0']);
  });

  it('keeps near a shallow slope with runs of edges and one step between them', () => {
    expect(line(0, 0, 6, 2)).toEqual([
      'H 0,0',
      'H 1,0',
      'V 2,0',
      'H 2,1',
      'H 3,1',
      'H 4,1',
      'V 5,1',
      'H 5,2',
    ]);
  });

  it('keeps near a steep slope', () => {
    expect(line(0, 0, 2, 5)).toEqual([
      'V 0,0',
      'H 0,1',
      'V 1,1',
      'V 1,2',
      'V 1,3',
      'H 1,4',
      'V 2,4',
    ]);
  });

  it('gives the same edges whichever end it starts from', () => {
    expect(line(6, 2, 0, 0)).toEqual(line(0, 0, 6, 2));
    expect(line(2, 0, 0, 5)).toEqual(line(0, 5, 2, 0));
    expect(line(3, 2, 3, 5)).toEqual(line(3, 5, 3, 2));
  });

  it('has nothing to draw between a corner and itself', () => {
    expect(line(4, 4, 4, 4)).toEqual([]);
  });

  it('drops the edges that fall outside the map', () => {
    expect(line(-2, 1, 2, 1, 5, 5)).toEqual(['H 0,1', 'H 1,1']);
    expect(line(3, 1, 7, 1, 5, 5)).toEqual(['H 3,1', 'H 4,1']);
    expect(line(2, -2, 2, 2, 5, 5)).toEqual(['V 2,0', 'V 2,1']);
    expect(line(2, 3, 2, 7, 5, 5)).toEqual(['V 2,3', 'V 2,4']);
    expect(line(0, -1, 0, 6, 5, 5)).toHaveLength(5);
    expect(line(5, -1, 5, 6, 5, 5)).toHaveLength(5);
    expect(line(-1, 0, 6, 0, 5, 5)).toHaveLength(5);
    expect(line(-1, 5, 6, 5, 5, 5)).toHaveLength(5);
    expect(line(-1, 6, 6, 6, 5, 5)).toEqual([]);
    expect(line(-1, -1, 6, -1, 5, 5)).toEqual([]);
    expect(line(-1, -1, -1, 6, 5, 5)).toEqual([]);
    expect(line(6, -1, 6, 6, 5, 5)).toEqual([]);
  });
});

const ring = (
  x2: number,
  y2: number,
  radius2: number,
  arc?: { from: number; to: number },
  width = 10,
  height = 10,
): string[] => drawn(ringEdges({ x2, y2 }, radius2, width, height, arc), width).sort();

describe('ringEdges', () => {
  it('rings the cell a circle of half a cell around its middle takes in', () => {
    expect(ring(5, 5, 1, undefined, 10, 10)).toEqual(['H 2,2', 'H 2,3', 'V 2,2', 'V 3,2']);
  });

  it('rings a circle of one cell around a corner as a square of four cells', () => {
    expect(ring(6, 6, 2)).toEqual([
      'H 2,2',
      'H 2,4',
      'H 3,2',
      'H 3,4',
      'V 2,2',
      'V 2,3',
      'V 4,2',
      'V 4,3',
    ]);
  });

  it('rings a circle of three cells around a corner', () => {
    expect(ring(10, 10, 6)).toEqual(
      [
        'V 2,3',
        'V 2,4',
        'V 2,5',
        'V 2,6',
        'V 8,3',
        'V 8,4',
        'V 8,5',
        'V 8,6',
        'V 3,2',
        'V 3,7',
        'V 7,2',
        'V 7,7',
        'H 3,2',
        'H 4,2',
        'H 5,2',
        'H 6,2',
        'H 3,8',
        'H 4,8',
        'H 5,8',
        'H 6,8',
        'H 2,3',
        'H 2,7',
        'H 7,3',
        'H 7,7',
      ].sort(),
    );
  });

  it('is symmetric and closed: every corner of the ring has two edges', () => {
    const edges = ringEdges({ x2: 10, y2: 10 }, 6, 10, 10);
    const corners = new Map<string, number>();
    for (const { axis, index } of edges) {
      const x = axis === 'horizontal' ? index % 10 : index % 11;
      const y = axis === 'horizontal' ? Math.floor(index / 10) : Math.floor(index / 11);
      const ends =
        axis === 'horizontal' ? [`${x},${y}`, `${x + 1},${y}`] : [`${x},${y}`, `${x},${y + 1}`];
      for (const end of ends) corners.set(end, (corners.get(end) ?? 0) + 1);
    }
    expect([...corners.values()].every((count) => count === 2)).toBe(true);
  });

  it('takes the quarter between east and south for an arc from 0 to 90', () => {
    expect(ring(10, 10, 6, { from: 0, to: 90 })).toEqual(
      ['V 8,5', 'V 8,6', 'V 7,7', 'H 7,7', 'H 5,8', 'H 6,8'].sort(),
    );
  });

  it('takes an arc whose end lies before its start by going round the circle', () => {
    expect(ring(10, 10, 6, { from: 270, to: 0 })).toEqual(
      ['V 8,3', 'V 8,4', 'V 7,2', 'H 5,2', 'H 6,2', 'H 7,3'].sort(),
    );
  });

  it('keeps the edges that lie exactly on the ends of the arc', () => {
    expect(ring(5, 5, 3, { from: 0, to: 90 })).toEqual(['H 2,4', 'H 3,4', 'V 4,2', 'V 4,3']);
    expect(ring(5, 5, 3, { from: 1, to: 89 })).toEqual(['H 3,4', 'V 4,3']);
    expect(ring(5, 5, 3, { from: 45, to: 91 })).toEqual(['H 2,4', 'H 3,4']);
  });

  it('takes the whole ring when the arc starts and ends at the same angle', () => {
    expect(ring(10, 10, 6, { from: 45, to: 45 })).toEqual(ring(10, 10, 6));
    expect(ring(10, 10, 6, { from: 0, to: 360 })).toEqual(ring(10, 10, 6));
  });

  it('counts angles beyond a turn and below zero', () => {
    expect(ring(10, 10, 6, { from: -360, to: 450 })).toEqual(ring(10, 10, 6, { from: 0, to: 90 }));
  });

  it('leaves out the part of the ring outside the map', () => {
    expect(ring(0, 0, 4, undefined, 5, 5)).toEqual(['H 0,2', 'H 1,1', 'V 1,1', 'V 2,0']);
  });

  it('lays the edges on the right and bottom borders of the map, and no others', () => {
    expect(ring(9, 9, 1, undefined, 5, 5)).toEqual(['H 4,4', 'H 4,5', 'V 4,4', 'V 5,4']);
    expect(ring(10, 4, 4, undefined, 5, 5)).toEqual([
      'H 3,1',
      'H 3,3',
      'H 4,0',
      'H 4,4',
      'V 3,1',
      'V 3,2',
      'V 4,0',
      'V 4,3',
    ]);
    expect(ring(6, 10, 2, undefined, 4, 5)).toEqual(['H 2,4', 'H 3,4', 'V 2,4', 'V 4,4']);
  });

  it('rings nothing when no cell lies within reach', () => {
    expect(ring(0, 0, 1)).toEqual([]);
  });
});

describe('discCells', () => {
  it('is the cells whose middle lies within the radius', () => {
    expect(discCells({ x2: 5, y2: 5 }, 1, 10, 10)).toEqual([22]);
    expect(discCells({ x2: 5, y2: 5 }, 2, 10, 10)).toEqual([12, 21, 22, 23, 32]);
    expect(discCells({ x2: 6, y2: 6 }, 2, 10, 10)).toEqual([22, 23, 32, 33]);
  });

  it('includes the cells exactly on the radius', () => {
    expect(discCells({ x2: 5, y2: 5 }, 4, 10, 10)).toHaveLength(13);
  });

  it('keeps to the map at its right and bottom borders', () => {
    expect(discCells({ x2: 10, y2: 10 }, 4, 5, 5)).toEqual([19, 23, 24]);
  });

  it('keeps to the map', () => {
    expect(discCells({ x2: 0, y2: 0 }, 4, 3, 3)).toEqual([0, 1, 3]);
  });
});

describe('cellRun', () => {
  const run = (a: [number, number], b: [number, number], width = 10, height = 10) =>
    cellRun({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }, width, height);

  it('is the one cell when both ends are the same', () => {
    expect(run([3, 4], [3, 4])).toEqual([43]);
  });

  it('follows a straight line along a row, a column and both diagonals, ends included', () => {
    expect(run([1, 2], [4, 2])).toEqual([21, 22, 23, 24]);
    expect(run([1, 2], [1, 4])).toEqual([21, 31, 41]);
    expect(run([1, 1], [3, 3])).toEqual([11, 22, 33]);
    expect(run([3, 1], [1, 3])).toEqual([13, 22, 31]);
  });

  it('runs backwards as it runs forwards', () => {
    expect(run([4, 2], [1, 2])).toEqual([24, 23, 22, 21]);
    expect(run([3, 3], [1, 1])).toEqual([33, 22, 11]);
  });

  it('takes one cell per step along the longer side, so a shallow line has a step in it', () => {
    expect(run([0, 0], [4, 2])).toEqual([0, 11, 12, 23, 24]);
    expect(run([0, 0], [2, 4])).toEqual([0, 11, 21, 32, 42]);
  });

  it('leaves out the cells beyond the map', () => {
    expect(run([3, 1], [6, 1], 5, 5)).toEqual([8, 9]);
    expect(run([1, 3], [1, 6], 5, 5)).toEqual([16, 21]);
    expect(run([-2, -2], [1, 1], 5, 5)).toEqual([0, 6]);
    expect(run([-2, 1], [1, 1], 5, 5)).toEqual([5, 6]);
    expect(run([1, -2], [1, 1], 5, 5)).toEqual([1, 6]);
  });
});
