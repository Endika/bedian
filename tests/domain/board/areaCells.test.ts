import { describe, expect, test } from 'vitest';
import {
  AREA_SHAPES,
  type AreaTemplate,
  areaCells,
  cellCode,
  cellOfCode,
  MAX_AREA_FEET,
} from '../../../src/domain/board/areaCells';
import { distanceFeet } from '../../../src/domain/board/distance';
import { MAX_SIDE } from '../../../src/domain/board/GridMap';

const MAP = { width: 20, height: 20, cellFeet: 5 };

const cellsOf = (template: AreaTemplate, map = MAP) => areaCells(template, map).map(cellOfCode);
const set = (template: AreaTemplate, map = MAP) =>
  new Set(cellsOf(template, map).map(({ x, y }) => `${x},${y}`));
const asList = (cells: readonly { x: number; y: number }[]) =>
  cells.map(({ x, y }) => `${x},${y}`).sort();

describe('the number of a cell', () => {
  test('is its row times the widest map plus its column, the same for any map', () => {
    expect(cellCode({ x: 0, y: 0 })).toBe(0);
    expect(cellCode({ x: 3, y: 2 })).toBe(2 * MAX_SIDE + 3);
    expect(cellCode({ x: MAX_SIDE - 1, y: MAX_SIDE - 1 })).toBe(MAX_SIDE * MAX_SIDE - 1);
  });

  test('is read back into its cell', () => {
    for (const cell of [
      { x: 0, y: 0 },
      { x: 59, y: 0 },
      { x: 0, y: 1 },
      { x: 17, y: 42 },
      { x: 59, y: 59 },
    ]) {
      expect(cellOfCode(cellCode(cell))).toEqual(cell);
    }
  });
});

test('there are four shapes and an area reaches 60 feet at most', () => {
  expect(AREA_SHAPES).toEqual(['sphere', 'cone', 'line', 'cube']);
  expect(MAX_AREA_FEET).toBe(60);
});

describe('a sphere', () => {
  test('holds the cells whose centre is within the radius of the centre of its cell', () => {
    const cells = set({ shape: 'sphere', x: 10, y: 10, feet: 20 });
    expect(cells.size).toBe(49);
    for (const inside of ['10,10', '14,10', '6,10', '10,14', '10,6', '13,12', '12,13', '8,7']) {
      expect(cells.has(inside)).toBe(true);
    }
    for (const outside of ['15,10', '14,11', '11,14', '13,13', '10,5', '5,10']) {
      expect(cells.has(outside)).toBe(false);
    }
  });

  test('of 5 feet is the cell and the four beside it, and a radius that is not whole is read as it is', () => {
    expect(asList(cellsOf({ shape: 'sphere', x: 4, y: 4, feet: 5 }))).toEqual(
      ['3,4', '4,3', '4,4', '4,5', '5,4'].sort(),
    );
    expect(set({ shape: 'sphere', x: 4, y: 4, feet: 10 }, { ...MAP, cellFeet: 10 }).size).toBe(5);
    expect(set({ shape: 'sphere', x: 4, y: 4, feet: 15 }, { ...MAP, cellFeet: 10 }).size).toBe(9);
  });

  test('lists its cells row by row, each from left to right', () => {
    expect(cellsOf({ shape: 'sphere', x: 4, y: 4, feet: 5 })).toEqual([
      { x: 4, y: 3 },
      { x: 3, y: 4 },
      { x: 4, y: 4 },
      { x: 5, y: 4 },
      { x: 4, y: 5 },
    ]);
  });

  test('keeps to the map, even when it starts on its corner', () => {
    expect(asList(cellsOf({ shape: 'sphere', x: 0, y: 0, feet: 10 }))).toEqual(
      ['0,0', '0,1', '0,2', '1,0', '1,1', '2,0'].sort(),
    );
    const far = cellsOf({ shape: 'sphere', x: 19, y: 19, feet: 10 });
    expect(far.every(({ x, y }) => x < 20 && y < 20)).toBe(true);
    expect(far).toHaveLength(6);
  });

  test('on a map that is not square keeps to its width and its height', () => {
    const wide = { width: 5, height: 3, cellFeet: 5 };
    const cells = cellsOf({ shape: 'sphere', x: 4, y: 2, feet: 20 }, wide);
    expect(cells.every(({ x, y }) => x < 5 && y < 3 && x >= 0 && y >= 0)).toBe(true);
    expect(cells.some(({ x }) => x === 4)).toBe(true);
    expect(cells.some(({ y }) => y === 2)).toBe(true);
    expect(cells.some(({ y }) => y === 0)).toBe(true);
    expect(cells.some(({ x }) => x === 0)).toBe(true);
  });
});

describe('a cube', () => {
  test('is a square of its side, with its cell in the middle when the side is odd', () => {
    expect(asList(cellsOf({ shape: 'cube', x: 5, y: 5, feet: 15 }))).toEqual(
      ['4,4', '4,5', '4,6', '5,4', '5,5', '5,6', '6,4', '6,5', '6,6'].sort(),
    );
  });

  test('of an even side reaches one cell farther to the right and below than to the left and above', () => {
    expect(asList(cellsOf({ shape: 'cube', x: 5, y: 5, feet: 10 }))).toEqual(
      ['5,5', '5,6', '6,5', '6,6'].sort(),
    );
    expect(cellsOf({ shape: 'cube', x: 5, y: 5, feet: 20 })).toHaveLength(16);
    expect(set({ shape: 'cube', x: 5, y: 5, feet: 20 }).has('4,4')).toBe(true);
    expect(set({ shape: 'cube', x: 5, y: 5, feet: 20 }).has('7,7')).toBe(true);
    expect(set({ shape: 'cube', x: 5, y: 5, feet: 20 }).has('3,3')).toBe(false);
    expect(set({ shape: 'cube', x: 5, y: 5, feet: 20 }).has('8,8')).toBe(false);
  });

  test('is a cell at least, however big the cells of the map are', () => {
    expect(cellsOf({ shape: 'cube', x: 5, y: 5, feet: 5 }, { ...MAP, cellFeet: 20 })).toEqual([
      { x: 5, y: 5 },
    ]);
  });

  test('keeps to the map', () => {
    expect(asList(cellsOf({ shape: 'cube', x: 0, y: 0, feet: 15 }))).toEqual(
      ['0,0', '0,1', '1,0', '1,1'].sort(),
    );
  });
});

describe('a cone', () => {
  test('towards the east widens by one cell above and below for each two cells it runs', () => {
    expect(asList(cellsOf({ shape: 'cone', x: 5, y: 5, feet: 15, aim: { x: 9, y: 5 } }))).toEqual(
      ['5,5', '6,5', '7,4', '7,5', '7,6', '8,4', '8,5', '8,6'].sort(),
    );
  });

  test('runs towards the cell it aims at, however far, not just beside it', () => {
    const near = areaCells({ shape: 'cone', x: 5, y: 5, feet: 15, aim: { x: 6, y: 5 } }, MAP);
    const far = areaCells({ shape: 'cone', x: 5, y: 5, feet: 15, aim: { x: 15, y: 5 } }, MAP);
    expect(far).toEqual(near);
  });

  test('has the same cells turned to any side', () => {
    const turned = (aim: { x: number; y: number }) =>
      asList(cellsOf({ shape: 'cone', x: 10, y: 10, feet: 15, aim }));
    expect(turned({ x: 11, y: 10 })).toHaveLength(8);
    expect(turned({ x: 9, y: 10 })).toEqual(
      ['10,10', '9,10', '8,9', '8,10', '8,11', '7,9', '7,10', '7,11'].sort(),
    );
    expect(turned({ x: 10, y: 11 })).toEqual(
      ['10,10', '10,11', '9,12', '10,12', '11,12', '9,13', '10,13', '11,13'].sort(),
    );
    expect(turned({ x: 10, y: 9 })).toEqual(
      ['10,10', '10,9', '9,8', '10,8', '11,8', '9,7', '10,7', '11,7'].sort(),
    );
  });

  test('towards a corner is a cone of the diagonal, with no cell behind it', () => {
    const cells = set({ shape: 'cone', x: 10, y: 10, feet: 20, aim: { x: 12, y: 12 } });
    for (const inside of ['10,10', '11,11', '12,12', '12,11', '11,12', '12,13', '14,14']) {
      expect(cells.has(inside)).toBe(true);
    }
    for (const outside of ['9,9', '10,9', '9,10', '12,9', '9,12', '15,15', '8,10']) {
      expect(cells.has(outside)).toBe(false);
    }
  });

  test('keeps to the map', () => {
    expect(asList(cellsOf({ shape: 'cone', x: 1, y: 1, feet: 10, aim: { x: 0, y: 0 } }))).toEqual([
      '0,0',
      '1,1',
    ]);
  });
});

describe('a line', () => {
  test('runs the cells between its cell and the one its length away, towards the cell it aims at', () => {
    expect(asList(cellsOf({ shape: 'line', x: 2, y: 2, feet: 30, aim: { x: 3, y: 2 } }))).toEqual([
      '2,2',
      '3,2',
      '4,2',
      '5,2',
      '6,2',
      '7,2',
      '8,2',
    ]);
    expect(asList(cellsOf({ shape: 'line', x: 8, y: 2, feet: 15, aim: { x: 8, y: 0 } }))).toEqual([
      '8,0',
      '8,1',
      '8,2',
    ]);
  });

  test('towards a corner touches the cells at its sides, as every line of the board does', () => {
    expect(asList(cellsOf({ shape: 'line', x: 4, y: 4, feet: 15, aim: { x: 9, y: 9 } }))).toEqual(
      ['4,4', '5,4', '4,5', '5,5', '6,5', '5,6', '6,6', '7,6', '6,7', '7,7'].sort(),
    );
  });

  test('keeps to the map', () => {
    const cells = cellsOf({ shape: 'line', x: 18, y: 5, feet: 30, aim: { x: 19, y: 5 } });
    expect(asList(cells)).toEqual(['18,5', '19,5']);
  });
});

test.each(['cone', 'line'] as const)(
  'a %s reaches whoever the board says is near enough, in any direction',
  (shape) => {
    const from = { x: 10, y: 10, size: 1 };
    const missed: string[] = [];
    for (let x = 0; x < MAP.width; x++) {
      for (let y = 0; y < MAP.height; y++) {
        const feet = distanceFeet(MAP, from, { x, y, size: 1 });
        if (feet === 0) continue;
        const cells = set({ shape, x: from.x, y: from.y, feet, aim: { x, y } });
        if (!cells.has(`${x},${y}`)) missed.push(`${x},${y}`);
      }
    }
    expect(missed).toEqual([]);
  },
);
