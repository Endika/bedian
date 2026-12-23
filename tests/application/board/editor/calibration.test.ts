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
});

describe('gridFromRect', () => {
  test('makes the cell a third of a square box and puts a line on each of its sides', () => {
    expect(gridFromRect({ x: 130, y: 250, width: 210, height: 210 })).toStrictEqual({
      ok: true,
      grid: { cellPx: 70, offsetX: 60, offsetY: 40 },
    });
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
});

describe('withOffset', () => {
  const grid = { cellPx: 70, offsetX: 10, offsetY: 20 };

  test('slides the grid to the offset', () => {
    expect(withOffset(grid, 33, 44)).toStrictEqual({ cellPx: 70, offsetX: 33, offsetY: 44 });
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
