import { describe, expect, test } from 'vitest';
import {
  CALIBRATION_CELLS,
  CALIBRATION_MESSAGES,
  defaultGrid,
  describeGrid,
  describeMissing,
  gridFromRect,
  missingCells,
  nudgeOffset,
  placeBackground,
  rectBetween,
  resizeCell,
  SQUARE_TOLERANCE,
  withOffset,
} from '../../../../src/application/board/editor/calibration';

const image = { width: 1000, height: 800 };

describe('constants', () => {
  test('a box covers 3×3 cells and may be a quarter off square', () => {
    expect(CALIBRATION_CELLS).toBe(3);
    expect(SQUARE_TOLERANCE).toBe(0.25);
  });

  test('every problem has its own message', () => {
    expect(Object.keys(CALIBRATION_MESSAGES)).toStrictEqual(['too_small', 'too_big', 'not_square']);
    expect(new Set(Object.values(CALIBRATION_MESSAGES)).size).toBe(3);
  });
});

describe('rectBetween', () => {
  test('is the box between the points in the order they were dragged', () => {
    expect(rectBetween({ x: 100, y: 200 }, { x: 400, y: 450 }, image)).toStrictEqual({
      x: 100,
      y: 200,
      width: 300,
      height: 250,
    });
  });

  test('is the same box when it was dragged up and to the left', () => {
    expect(rectBetween({ x: 400, y: 450 }, { x: 100, y: 200 }, image)).toStrictEqual({
      x: 100,
      y: 200,
      width: 300,
      height: 250,
    });
    expect(rectBetween({ x: 400, y: 200 }, { x: 100, y: 450 }, image)).toStrictEqual({
      x: 100,
      y: 200,
      width: 300,
      height: 250,
    });
    expect(rectBetween({ x: 100, y: 450 }, { x: 400, y: 200 }, image)).toStrictEqual({
      x: 100,
      y: 200,
      width: 300,
      height: 250,
    });
  });

  test('is cut at the four sides of the picture', () => {
    expect(rectBetween({ x: -50, y: -30 }, { x: 40, y: 60 }, image)).toStrictEqual({
      x: 0,
      y: 0,
      width: 40,
      height: 60,
    });
    expect(rectBetween({ x: 960, y: 770 }, { x: 1100, y: 900 }, image)).toStrictEqual({
      x: 960,
      y: 770,
      width: 40,
      height: 30,
    });
  });

  test('is empty when both points are outside on the same side', () => {
    expect(rectBetween({ x: -20, y: 10 }, { x: -5, y: 30 }, image)).toStrictEqual({
      x: 0,
      y: 10,
      width: 0,
      height: 20,
    });
    expect(rectBetween({ x: 1020, y: 10 }, { x: 1500, y: 30 }, image)).toStrictEqual({
      x: 1000,
      y: 10,
      width: 0,
      height: 20,
    });
    expect(rectBetween({ x: 10, y: 900 }, { x: 30, y: 950 }, image)).toStrictEqual({
      x: 10,
      y: 800,
      width: 20,
      height: 0,
    });
    expect(rectBetween({ x: 10, y: -90 }, { x: 30, y: -5 }, image)).toStrictEqual({
      x: 10,
      y: 0,
      width: 20,
      height: 0,
    });
  });
});

describe('gridFromRect', () => {
  test('makes the cell a third of a square box and puts a line on each of its sides', () => {
    expect(gridFromRect({ x: 130, y: 250, width: 210, height: 210 })).toStrictEqual({
      ok: true,
      grid: { cellPx: 70, offsetX: 60, offsetY: 40 },
    });
  });

  test('takes the mean of the two sides, rounded', () => {
    const result = gridFromRect({ x: 0, y: 0, width: 200, height: 221 });
    expect(result).toStrictEqual({ ok: true, grid: { cellPx: 70, offsetX: 65, offsetY: 6 } });
    const other = gridFromRect({ x: 0, y: 0, width: 200, height: 220 });
    expect(other.ok && other.grid.cellPx).toBe(70);
    const lower = gridFromRect({ x: 0, y: 0, width: 200, height: 218 });
    expect(lower.ok && lower.grid.cellPx).toBe(70);
    const edge = gridFromRect({ x: 0, y: 0, width: 200, height: 217 });
    expect(edge.ok && edge.grid.cellPx).toBe(70);
    const down = gridFromRect({ x: 0, y: 0, width: 200, height: 214 });
    expect(down.ok && down.grid.cellPx).toBe(69);
  });

  test('spreads the error of the drag: the box is centred on its nine cells', () => {
    // three cells of 71 are 213 px: half a pixel is left on each side of a box 214 wide, so the first line is at 100.5
    const result = gridFromRect({ x: 100, y: 100, width: 214, height: 214 });
    expect(result).toStrictEqual({ ok: true, grid: { cellPx: 71, offsetX: 30, offsetY: 30 } });
  });

  test('wraps the offset into one cell, however far from the corner the box is', () => {
    expect(gridFromRect({ x: 500, y: 400, width: 210, height: 210 })).toStrictEqual({
      ok: true,
      grid: { cellPx: 70, offsetX: 10, offsetY: 50 },
    });
  });

  test('wraps a first line that falls before the corner of the box to the end of the cell', () => {
    // three cells of 68 are 204 px, two more than the 200 of the box: the first line is 2 px before it
    expect(gridFromRect({ x: 0, y: 0, width: 200, height: 210 })).toStrictEqual({
      ok: true,
      grid: { cellPx: 68, offsetX: 66, offsetY: 3 },
    });
  });

  test('rounds the first line half a pixel away from it to the next whole pixel', () => {
    expect(gridFromRect({ x: 1, y: 3, width: 200, height: 200 })).toStrictEqual({
      ok: true,
      grid: { cellPx: 67, offsetX: 1, offsetY: 3 },
    });
  });

  test('rounds a box that does not sit on whole pixels', () => {
    const result = gridFromRect({ x: 130.4, y: 250.6, width: 210, height: 210 });
    expect(result).toStrictEqual({ ok: true, grid: { cellPx: 70, offsetX: 60, offsetY: 41 } });
  });

  test('accepts the smallest and the largest cell of a map', () => {
    const small = gridFromRect({ x: 0, y: 0, width: 24, height: 24 });
    expect(small).toStrictEqual({ ok: true, grid: { cellPx: 8, offsetX: 0, offsetY: 0 } });
    const large = gridFromRect({ x: 0, y: 0, width: 1536, height: 1536 });
    expect(large).toStrictEqual({ ok: true, grid: { cellPx: 512, offsetX: 0, offsetY: 0 } });
  });

  test('refuses a cell smaller than 8 px and one larger than 512 px', () => {
    expect(gridFromRect({ x: 0, y: 0, width: 22, height: 22 })).toStrictEqual({
      ok: false,
      problem: 'too_small',
    });
    expect(gridFromRect({ x: 0, y: 0, width: 0, height: 0 })).toStrictEqual({
      ok: false,
      problem: 'too_small',
    });
    expect(gridFromRect({ x: 0, y: 0, width: 1539, height: 1539 })).toStrictEqual({
      ok: false,
      problem: 'too_big',
    });
  });

  test('accepts a box off square by a quarter of its longer side and refuses one a bit more', () => {
    const ok = gridFromRect({ x: 0, y: 0, width: 240, height: 180 });
    expect(ok).toStrictEqual({ ok: true, grid: { cellPx: 70, offsetX: 15, offsetY: 55 } });
    const wide = gridFromRect({ x: 0, y: 0, width: 241, height: 180 });
    expect(wide).toStrictEqual({ ok: false, problem: 'not_square' });
    const tall = gridFromRect({ x: 0, y: 0, width: 180, height: 241 });
    expect(tall).toStrictEqual({ ok: false, problem: 'not_square' });
    const tallOk = gridFromRect({ x: 0, y: 0, width: 180, height: 240 });
    expect(tallOk.ok).toBe(true);
  });

  test('reports a thin box as not square rather than too small', () => {
    expect(gridFromRect({ x: 0, y: 0, width: 300, height: 30 })).toStrictEqual({
      ok: false,
      problem: 'not_square',
    });
  });

  test('says too small before not square for a box that is both', () => {
    expect(gridFromRect({ x: 0, y: 0, width: 40, height: 4 })).toStrictEqual({
      ok: false,
      problem: 'too_small',
    });
  });

  test('says too big before not square for a box that is both', () => {
    expect(gridFromRect({ x: 0, y: 0, width: 4000, height: 100 })).toStrictEqual({
      ok: false,
      problem: 'too_big',
    });
  });
});

describe('withOffset', () => {
  const grid = { cellPx: 70, offsetX: 10, offsetY: 20 };

  test('slides the grid to the offset', () => {
    expect(withOffset(grid, 33, 44)).toStrictEqual({ cellPx: 70, offsetX: 33, offsetY: 44 });
  });

  test('wraps past the end of the cell and before its start', () => {
    expect(withOffset(grid, 70, 71)).toStrictEqual({ cellPx: 70, offsetX: 0, offsetY: 1 });
    expect(withOffset(grid, -1, -71)).toStrictEqual({ cellPx: 70, offsetX: 69, offsetY: 69 });
    expect(withOffset(grid, 69, 0)).toStrictEqual({ cellPx: 70, offsetX: 69, offsetY: 0 });
  });

  test('is the same grid when the offset ends up where it was or is not whole', () => {
    expect(withOffset(grid, 10, 20)).toBe(grid);
    expect(withOffset(grid, 80, 90)).toBe(grid);
    expect(withOffset(grid, 10.5, 20)).toBe(grid);
    expect(withOffset(grid, 10, 20.5)).toBe(grid);
    expect(withOffset(grid, Number.NaN, 20)).toBe(grid);
  });

  test('moves one axis alone', () => {
    expect(withOffset(grid, 11, 20)).toStrictEqual({ ...grid, offsetX: 11 });
    expect(withOffset(grid, 10, 21)).toStrictEqual({ ...grid, offsetY: 21 });
  });
});

describe('nudgeOffset', () => {
  const grid = { cellPx: 64, offsetX: 0, offsetY: 63 };

  test('moves by whole pixels', () => {
    expect(nudgeOffset(grid, 3, -5)).toStrictEqual({ cellPx: 64, offsetX: 3, offsetY: 58 });
  });

  test('wraps around the cell: the same lines come back', () => {
    expect(nudgeOffset(grid, -1, 1)).toStrictEqual({ cellPx: 64, offsetX: 63, offsetY: 0 });
  });

  test('does nothing for a step that is not whole or not a step', () => {
    expect(nudgeOffset(grid, 0, 0)).toBe(grid);
    expect(nudgeOffset(grid, 0.5, 0)).toBe(grid);
    expect(nudgeOffset(grid, 64, -64)).toBe(grid);
  });
});

describe('resizeCell', () => {
  const grid = { cellPx: 70, offsetX: 10, offsetY: 20 };

  test('keeps the line nearest to the anchor where it was', () => {
    // lines at x = 10 + 70k; the nearest to 355 is k = 5 (360)
    const next = resizeCell(grid, 72, { x: 355, y: 340 });
    // x: 360 - 5 * 72 = 0; y: the lines are at 20 + 70k and 340 is nearest to k = 5 (370): 370 - 360 = 10
    expect(next).toStrictEqual({ cellPx: 72, offsetX: 0, offsetY: 10 });
  });

  test('keeps the line when the anchor is on it and when it is on the first one', () => {
    expect(resizeCell(grid, 71, { x: 10, y: 20 })).toStrictEqual({
      cellPx: 71,
      offsetX: 10,
      offsetY: 20,
    });
  });

  test('picks the line before the anchor when it is nearer, and the one after when that is', () => {
    // anchor 44: lines at 10 (34 away) and 80 (36 away): k = 0 stays at 10
    expect(resizeCell(grid, 80, { x: 44, y: 54 })).toStrictEqual({
      cellPx: 80,
      offsetX: 10,
      offsetY: 20,
    });
    // anchor 46: lines at 10 (36 away) and 80 (34 away): k = 1 stays at 80, so 80 - 80 = 0;
    // on y the lines are at 20 and 90, and 56 is nearer to 90: 90 - 80 = 10
    expect(resizeCell(grid, 80, { x: 46, y: 56 })).toStrictEqual({
      cellPx: 80,
      offsetX: 0,
      offsetY: 10,
    });
  });

  test('wraps the offset into the new cell', () => {
    // the line k = 2 is at 150 and stays there: 150 - 2 * 20 = 110, which wraps to 10 in a cell of 20
    const next = resizeCell({ cellPx: 70, offsetX: 10, offsetY: 10 }, 20, { x: 150, y: 150 });
    expect(next).toStrictEqual({ cellPx: 20, offsetX: 10, offsetY: 10 });
    const far = resizeCell({ cellPx: 70, offsetX: 10, offsetY: 10 }, 33, { x: 640, y: 10 });
    // k = 9 at 640 stays: 640 - 9 * 33 = 343 mod 33 = 13 ; y: k = 0 stays at 10
    expect(far).toStrictEqual({ cellPx: 33, offsetX: 13, offsetY: 10 });
  });

  test('works with an anchor before the first line', () => {
    const next = resizeCell({ cellPx: 70, offsetX: 50, offsetY: 50 }, 60, { x: 0, y: 0 });
    // nearest line k = -1 at -20 stays: -20 + 60 = 40
    expect(next).toStrictEqual({ cellPx: 60, offsetX: 40, offsetY: 40 });
  });

  test('accepts the limits of a map and refuses what is beyond them', () => {
    expect(resizeCell(grid, 8, { x: 10, y: 20 }).cellPx).toBe(8);
    expect(resizeCell(grid, 512, { x: 10, y: 20 }).cellPx).toBe(512);
    expect(resizeCell(grid, 7, { x: 10, y: 20 })).toBe(grid);
    expect(resizeCell(grid, 513, { x: 10, y: 20 })).toBe(grid);
  });

  test('is the same grid for a size that is not whole or is the one it has', () => {
    expect(resizeCell(grid, 70.5, { x: 10, y: 20 })).toBe(grid);
    expect(resizeCell(grid, Number.NaN, { x: 10, y: 20 })).toBe(grid);
    expect(resizeCell(grid, 70, { x: 300, y: 300 })).toBe(grid);
  });
});

describe('defaultGrid', () => {
  test('is the biggest whole cell with which the map fits the picture, from its corner', () => {
    expect(defaultGrid({ width: 10, height: 10 }, { width: 1000, height: 800 })).toStrictEqual({
      cellPx: 80,
      offsetX: 0,
      offsetY: 0,
    });
    expect(defaultGrid({ width: 10, height: 10 }, { width: 800, height: 1000 })).toStrictEqual({
      cellPx: 80,
      offsetX: 0,
      offsetY: 0,
    });
  });

  test('rounds down', () => {
    expect(defaultGrid({ width: 7, height: 5 }, { width: 1000, height: 1000 }).cellPx).toBe(142);
    expect(defaultGrid({ width: 7, height: 9 }, { width: 1000, height: 1000 }).cellPx).toBe(111);
  });

  test('stays within the limits of a cell', () => {
    expect(defaultGrid({ width: 60, height: 60 }, { width: 100, height: 100 }).cellPx).toBe(8);
    expect(defaultGrid({ width: 5, height: 5 }, { width: 2560, height: 2560 }).cellPx).toBe(512);
    expect(defaultGrid({ width: 5, height: 5 }, { width: 2540, height: 2540 }).cellPx).toBe(508);
  });
});

describe('missingCells', () => {
  const map = { width: 12, height: 9 };
  const grid = { cellPx: 64, offsetX: 0, offsetY: 0 };

  test('counts the columns and rows that fall off the picture', () => {
    expect(missingCells(map, grid, { width: 640, height: 576 })).toStrictEqual({
      columns: 2,
      rows: 0,
    });
    expect(missingCells(map, grid, { width: 768, height: 512 })).toStrictEqual({
      columns: 0,
      rows: 1,
    });
  });

  test('has none when the picture is exactly or more than enough', () => {
    expect(missingCells(map, grid, { width: 768, height: 576 })).toStrictEqual({
      columns: 0,
      rows: 0,
    });
    expect(missingCells(map, grid, { width: 2000, height: 2000 })).toStrictEqual({
      columns: 0,
      rows: 0,
    });
  });

  test('counts a cell the picture only half covers as missing', () => {
    expect(missingCells(map, grid, { width: 767, height: 575 })).toStrictEqual({
      columns: 1,
      rows: 1,
    });
  });

  test('takes the offset off the picture', () => {
    expect(
      missingCells(map, { cellPx: 64, offsetX: 1, offsetY: 63 }, { width: 768, height: 576 }),
    ).toStrictEqual({ columns: 1, rows: 1 });
  });
});

describe('placeBackground', () => {
  const picture = { width: 1000, height: 800 };

  test('puts the first grid line of the picture on the corner of the map', () => {
    expect(placeBackground({ cellPx: 100, offsetX: 30, offsetY: 20 }, 50, picture)).toStrictEqual({
      x: -15,
      y: -10,
      width: 500,
      height: 400,
    });
  });

  test('scales the picture so that a grid cell is a cell of the screen', () => {
    expect(placeBackground({ cellPx: 50, offsetX: 0, offsetY: 0 }, 100, picture)).toStrictEqual({
      x: -0,
      y: -0,
      width: 2000,
      height: 1600,
    });
  });
});

describe('describeGrid', () => {
  test('says the size of the cell and where the first lines are', () => {
    expect(describeGrid({ cellPx: 70, offsetX: 12, offsetY: 5 })).toBe(
      'Casillas de 70 píxeles; la primera línea está a 12 píxeles del borde izquierdo y a 5 del superior.',
    );
  });
});

describe('describeMissing', () => {
  test('is null when nothing is missing', () => {
    expect(describeMissing({ columns: 0, rows: 0 })).toBeNull();
  });

  test('names the columns, the rows or both, in singular and plural', () => {
    const tail = 'de dibujo: esas casillas se verán sin imagen.';
    expect(describeMissing({ columns: 1, rows: 0 })).toBe(
      `Con esta rejilla al mapa le faltan 1 columna ${tail}`,
    );
    expect(describeMissing({ columns: 2, rows: 0 })).toBe(
      `Con esta rejilla al mapa le faltan 2 columnas ${tail}`,
    );
    expect(describeMissing({ columns: 0, rows: 1 })).toBe(
      `Con esta rejilla al mapa le faltan 1 fila ${tail}`,
    );
    expect(describeMissing({ columns: 0, rows: 3 })).toBe(
      `Con esta rejilla al mapa le faltan 3 filas ${tail}`,
    );
    expect(describeMissing({ columns: 2, rows: 1 })).toBe(
      `Con esta rejilla al mapa le faltan 2 columnas y 1 fila ${tail}`,
    );
  });
});
