import { describe, expect, it } from 'vitest';
import {
  cellRun,
  discCells,
  lineEdges,
  ringEdges,
  type SmoothShape,
  smoothLine,
  smoothRing,
} from '../../../src/domain/board/edgeShapes';
import type { Cell, EdgeAddress } from '../../../src/domain/board/edges';
import type { Diagonal, GridMap } from '../../../src/domain/board/GridMap';
import { buildWorld, checkStep } from '../../../src/domain/board/moveStep';
import { buildOpacity, SIGHT_SCALE } from '../../../src/domain/board/visibility/opacity';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { context, mover, openMap } from './moveFixtures';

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

/** The shape as a picture, two characters per cell: `-` and `|` are edges, `\` and `/` diagonal walls. */
const picture = (shape: SmoothShape, width: number, height: number): string[] => {
  const rows = Array.from({ length: 2 * height + 1 }, () => Array<string>(2 * width + 1).fill(' '));
  for (const { axis, index } of shape.edges) {
    if (axis === 'horizontal') rows[2 * Math.floor(index / width)]![2 * (index % width) + 1] = '-';
    else rows[2 * Math.floor(index / (width + 1)) + 1]![2 * (index % (width + 1))] = '|';
  }
  for (const { cell, diagonal } of shape.diagonals) {
    rows[2 * Math.floor(cell / width) + 1]![2 * (cell % width) + 1] =
      diagonal === 'backslash' ? '\\' : '/';
  }
  return rows.map((row) => row.join('').trimEnd()).filter((row) => row !== '');
};

const ringPicture = (x2: number, y2: number, radius2: number, arc?: { from: number; to: number }) =>
  picture(smoothRing({ x2, y2 }, radius2, 8, 8, arc), 8, 8);

const linePicture = (a: Cell, b: Cell) => picture(smoothLine(a, b, 8, 8), 8, 8);

describe('smoothRing', () => {
  it('turns a circle of radius 2 around a corner into a diamond of eight diagonals', () => {
    expect(ringPicture(8, 8, 4)).toEqual([
      '       / \\',
      '     /     \\',
      '     \\     /',
      '       \\ /',
    ]);
  });

  it('keeps the tips of a circle of radius 2 around a cell as edges, and cuts the shoulders', () => {
    expect(ringPicture(9, 9, 4)).toEqual([
      '         -',
      '        | |',
      '       /   \\',
      '     -       -',
      '    |         |',
      '     -       -',
      '       \\   /',
      '        | |',
      '         -',
    ]);
  });

  it('is an octagon with straight sides for a circle of radius 3 around a corner', () => {
    expect(ringPicture(8, 8, 6)).toEqual([
      '       - -',
      '     /     \\',
      '   /         \\',
      '  |           |',
      '  |           |',
      '   \\         /',
      '     \\     /',
      '       - -',
    ]);
  });

  it('keeps the one cell tips of a circle of radius 3 around a cell', () => {
    expect(ringPicture(9, 9, 6)).toEqual([
      '         -',
      '        | |',
      '       -   -',
      '     /       \\',
      '    |         |',
      '   -           -',
      '  |             |',
      '   -           -',
      '    |         |',
      '     \\       /',
      '       -   -',
      '        | |',
      '         -',
    ]);
  });

  it('cuts only the steps inside a 180 degree arc', () => {
    expect(ringPicture(8, 8, 6, { from: 0, to: 180 })).toEqual([
      '  |           |',
      '   \\         /',
      '     \\     /',
      '       - -',
    ]);
  });

  it('cuts only the steps inside a quarter arc, ends included', () => {
    expect(ringPicture(8, 8, 6, { from: 0, to: 90 })).toEqual([
      '              |',
      '             /',
      '           /',
      '         -',
    ]);
  });

  it('keeps a step whose other edge falls outside the arc', () => {
    const edges = ringEdges({ x2: 8, y2: 8 }, 6, 8, 8, { from: 0, to: 40 });
    const shape = smoothRing({ x2: 8, y2: 8 }, 6, 8, 8, { from: 0, to: 40 });
    expect(shape.edges.length + 2 * shape.diagonals.length).toBe(edges.length);
    expect(shape.edges.length).toBeGreaterThan(0);
  });

  it('is cut at the border of the map', () => {
    expect(ringPicture(2, 2, 6)).toEqual(['        |', '        |', '       /', '     /', ' - -']);
  });

  it('takes every edge of the ring once, as an edge or as half of a diagonal', () => {
    for (const [x2, y2, radius2] of [
      [8, 8, 4],
      [9, 9, 4],
      [8, 8, 6],
      [9, 9, 6],
      [2, 2, 6],
    ] as const) {
      const shape = smoothRing({ x2, y2 }, radius2, 8, 8);
      expect(shape.edges.length + 2 * shape.diagonals.length).toBe(
        ringEdges({ x2, y2 }, radius2, 8, 8).length,
      );
    }
  });

  it('has nothing for a circle outside the map', () => {
    expect(smoothRing({ x2: 40, y2: 40 }, 4, 8, 8)).toEqual({ edges: [], diagonals: [] });
  });

  it('draws a single cell as a square', () => {
    expect(ringPicture(5, 5, 1)).toEqual(['     -', '    | |', '     -']);
  });
});

describe('smoothLine', () => {
  it('is a chain of diagonal cells at 45 degrees', () => {
    expect(linePicture({ x: 1, y: 1 }, { x: 5, y: 5 })).toEqual([
      '   \\',
      '     \\',
      '       \\',
      '         \\',
    ]);
  });

  it('rises to the right at 45 degrees with slashes', () => {
    expect(linePicture({ x: 1, y: 5 }, { x: 4, y: 2 })).toEqual(['       /', '     /', '   /']);
  });

  it('names the direction of each diagonal', () => {
    expect(smoothLine({ x: 1, y: 1 }, { x: 3, y: 3 }, 8, 8).diagonals).toEqual([
      { cell: 9, diagonal: 'backslash' },
      { cell: 18, diagonal: 'backslash' },
    ]);
    expect(smoothLine({ x: 1, y: 3 }, { x: 3, y: 1 }, 8, 8).diagonals).toEqual([
      { cell: 17, diagonal: 'slash' },
      { cell: 10, diagonal: 'slash' },
    ]);
  });

  it('is runs of edges joined by one diagonal at each step on a shallow slope', () => {
    expect(linePicture({ x: 0, y: 0 }, { x: 6, y: 2 })).toEqual([
      ' -',
      '   \\',
      '     - -',
      '         \\',
      '           -',
    ]);
  });

  it('is plain edges along a vertical line', () => {
    expect(linePicture({ x: 3, y: 5 }, { x: 3, y: 2 })).toEqual(['      |', '      |', '      |']);
  });

  it('keeps the edges of a turn whose cell is off the map', () => {
    expect(linePicture({ x: 6, y: 6 }, { x: 10, y: 10 })).toEqual([
      '             \\',
      '               \\',
    ]);
  });

  it('keeps the edges of a turn at the far side of the map', () => {
    expect(smoothLine({ x: 7, y: 8 }, { x: 8, y: 8 }, 8, 8).edges).toHaveLength(1);
    expect(smoothLine({ x: 8, y: 7 }, { x: 8, y: 8 }, 8, 8).edges).toHaveLength(1);
  });

  it('keeps the edges of a turn whose cell is past the right or the bottom of the map', () => {
    expect(smoothLine({ x: 8, y: 0 }, { x: 10, y: 2 }, 8, 8).diagonals).toEqual([]);
    expect(smoothLine({ x: 0, y: 8 }, { x: 2, y: 10 }, 8, 8).diagonals).toEqual([]);
  });

  it('gives the same shape whichever end it starts from', () => {
    expect(smoothLine({ x: 6, y: 2 }, { x: 0, y: 0 }, 8, 8)).toEqual(
      smoothLine({ x: 0, y: 0 }, { x: 6, y: 2 }, 8, 8),
    );
  });

  it('has nothing from a corner to itself', () => {
    expect(smoothLine({ x: 2, y: 2 }, { x: 2, y: 2 }, 8, 8)).toEqual({ edges: [], diagonals: [] });
  });
});

const CLOSURE_SIZE = 12;

const shapeMap = (shape: SmoothShape): GridMap => {
  const base = openMap(CLOSURE_SIZE, CLOSURE_SIZE);
  const edges = { horizontal: [...base.edges.horizontal], vertical: [...base.edges.vertical] };
  for (const { axis, index } of shape.edges) edges[axis][index] = { kind: 'wall' };
  const diagonals: Diagonal[] = [...base.diagonals];
  for (const { cell, diagonal } of shape.diagonals) diagonals[cell] = diagonal;
  return { ...base, edges, diagonals };
};

const stairs = (edges: EdgeAddress[]): GridMap => shapeMap({ edges, diagonals: [] });

const neighbours = (cell: Cell): Cell[] =>
  [-1, 0, 1].flatMap((dy) =>
    [-1, 0, 1].flatMap((dx) =>
      (dx !== 0 || dy !== 0) &&
      cell.x + dx >= 0 &&
      cell.y + dy >= 0 &&
      cell.x + dx < CLOSURE_SIZE &&
      cell.y + dy < CLOSURE_SIZE
        ? [{ x: cell.x + dx, y: cell.y + dy }]
        : [],
    ),
  );

const canStep = (map: GridMap, from: Cell, to: Cell): boolean =>
  checkStep(buildWorld(map, mover(from.x, from.y), srdMovement, context()), from, to, false).ok;

/** Every cell a creature can walk to from `start`, one step at a time, as indices. */
function walkable(map: GridMap, start: Cell): Set<number> {
  const seen = new Set([start.y * CLOSURE_SIZE + start.x]);
  const queue = [start];
  for (let cell = queue.shift(); cell; cell = queue.shift()) {
    for (const next of neighbours(cell)) {
      const index = next.y * CLOSURE_SIZE + next.x;
      if (!seen.has(index) && canStep(map, cell, next)) {
        seen.add(index);
        queue.push(next);
      }
    }
  }
  return seen;
}

/** Every tile that light could reach on the sight grid from the middle of `start`, as indices into `opaque`. */
function seen(map: GridMap, start: Cell): Set<number> {
  const { columns, rows, pad, stride, opaque } = buildOpacity(map, SIGHT_SCALE);
  const at = (column: number, row: number) => (row + pad) * stride + column + pad;
  const first = {
    column: SIGHT_SCALE * start.x + SIGHT_SCALE / 2,
    row: SIGHT_SCALE * start.y + SIGHT_SCALE / 2,
  };
  const reached = new Set([at(first.column, first.row)]);
  const queue = [first];
  for (let tile = queue.shift(); tile; tile = queue.shift()) {
    for (const [dc, dr] of [
      [-1, -1],
      [0, -1],
      [1, -1],
      [-1, 0],
      [1, 0],
      [-1, 1],
      [0, 1],
      [1, 1],
    ] as const) {
      const column = tile.column + dc;
      const row = tile.row + dr;
      const index = at(column, row);
      if (column < 0 || row < 0 || column >= columns || row >= rows) continue;
      if (opaque[index] || reached.has(index)) continue;
      reached.add(index);
      queue.push({ column, row });
    }
  }
  return reached;
}

const middleTile = (map: GridMap, cell: Cell): number => {
  const { pad, stride } = buildOpacity(map, SIGHT_SCALE);
  return (
    (SIGHT_SCALE * cell.y + SIGHT_SCALE / 2 + pad) * stride +
    SIGHT_SCALE * cell.x +
    SIGHT_SCALE / 2 +
    pad
  );
};

describe('a smooth circle', () => {
  const circles = [
    { name: 'of radius 2 around a corner', x2: 12, y2: 12, radius2: 4, inside: { x: 5, y: 5 } },
    { name: 'of radius 2 around a cell', x2: 13, y2: 13, radius2: 4, inside: { x: 6, y: 6 } },
    { name: 'of radius 3 around a corner', x2: 12, y2: 12, radius2: 6, inside: { x: 5, y: 5 } },
    { name: 'of radius 3 around a cell', x2: 13, y2: 13, radius2: 6, inside: { x: 6, y: 6 } },
    { name: 'of radius 3 cut by the border', x2: 2, y2: 2, radius2: 6, inside: { x: 0, y: 0 } },
  ];

  it.each(circles)('keeps everybody in the circle $name', ({ x2, y2, radius2, inside }) => {
    const map = shapeMap(smoothRing({ x2, y2 }, radius2, CLOSURE_SIZE, CLOSURE_SIZE));
    const inDisc = new Set(discCells({ x2, y2 }, radius2, CLOSURE_SIZE, CLOSURE_SIZE));
    const walk = walkable(map, inside);
    expect(walk.size).toBeGreaterThan(0);
    expect([...walk].every((cell) => inDisc.has(cell))).toBe(true);
  });

  it.each(circles)('keeps the sight in the circle $name', ({ x2, y2, radius2, inside }) => {
    const map = shapeMap(smoothRing({ x2, y2 }, radius2, CLOSURE_SIZE, CLOSURE_SIZE));
    const reached = seen(map, inside);
    for (const cell of [
      { x: 11, y: 11 },
      { x: 11, y: 0 },
      { x: 0, y: 11 },
      { x: 6, y: 11 },
    ]) {
      expect(reached.has(middleTile(map, cell))).toBe(false);
    }
  });
});

describe('what a smooth shape blocks', () => {
  const blockedSteps = (map: GridMap): string[] =>
    Array.from({ length: CLOSURE_SIZE * CLOSURE_SIZE }, (_, index) => ({
      x: index % CLOSURE_SIZE,
      y: Math.floor(index / CLOSURE_SIZE),
    })).flatMap((from) =>
      neighbours(from)
        .filter((to) => !canStep(map, from, to))
        .map((to) => `${from.x},${from.y}>${to.x},${to.y}`),
    );

  it.each([
    {
      name: 'a 180 degree arc',
      edges: ringEdges({ x2: 12, y2: 12 }, 8, 12, 12, { from: 0, to: 180 }),
      smooth: smoothRing({ x2: 12, y2: 12 }, 8, 12, 12, { from: 0, to: 180 }),
    },
    {
      name: 'a quarter arc',
      edges: ringEdges({ x2: 12, y2: 12 }, 8, 12, 12, { from: 0, to: 90 }),
      smooth: smoothRing({ x2: 12, y2: 12 }, 8, 12, 12, { from: 0, to: 90 }),
    },
    {
      name: 'a 45 degree line',
      edges: lineEdges({ x: 1, y: 1 }, { x: 9, y: 9 }, 12, 12),
      smooth: smoothLine({ x: 1, y: 1 }, { x: 9, y: 9 }, 12, 12),
    },
    {
      name: 'a shallow line',
      edges: lineEdges({ x: 0, y: 2 }, { x: 11, y: 6 }, 12, 12),
      smooth: smoothLine({ x: 0, y: 2 }, { x: 11, y: 6 }, 12, 12),
    },
    {
      name: 'a steep line',
      edges: lineEdges({ x: 3, y: 0 }, { x: 5, y: 11 }, 12, 12),
      smooth: smoothLine({ x: 3, y: 0 }, { x: 5, y: 11 }, 12, 12),
    },
  ])('stops every step that the staircase of $name stopped', ({ edges, smooth }) => {
    const walls = shapeMap(smooth);
    const smoothBlocked = new Set(blockedSteps(walls));
    const solid = (step: string) => {
      const [x, y] = step.split('>')[0]!.split(',').map(Number) as [number, number];
      return walls.diagonals[y * CLOSURE_SIZE + x] !== 'none';
    };
    const stairBlocked = blockedSteps(stairs(edges)).filter((step) => !solid(step));
    expect(stairBlocked.length).toBeGreaterThan(0);
    expect(stairBlocked.filter((step) => !smoothBlocked.has(step))).toEqual([]);
  });

  it.each([
    { name: 'a 45 degree line', a: { x: 0, y: 0 }, b: { x: 12, y: 12 } },
    { name: 'a shallow line', a: { x: 0, y: 3 }, b: { x: 12, y: 7 } },
    { name: 'a steep line', a: { x: 4, y: 0 }, b: { x: 7, y: 12 } },
  ])('divides the map in two along $name, for walking and for sight', ({ a, b }) => {
    const map = shapeMap(smoothLine(a, b, CLOSURE_SIZE, CLOSURE_SIZE));
    const upper = a.y === 0 ? { x: 11, y: 0 } : { x: 6, y: 0 };
    const lower = a.y === 0 ? { x: 0, y: 11 } : { x: 6, y: 11 };
    expect(walkable(map, upper).has(lower.y * CLOSURE_SIZE + lower.x)).toBe(false);
    expect(seen(map, upper).has(middleTile(map, lower))).toBe(false);
  });
});
