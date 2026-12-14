import { describe, expect, test } from 'vitest';
import { cellOfPoint, cellUnder } from '../../../../src/application/board/table/cellAt';

describe('the cell under a point of the map', () => {
  test('is the whole cell it falls in, edges to the cell after', () => {
    expect(cellOfPoint({ x: 0, y: 0 }, 40)).toStrictEqual({ x: 0, y: 0 });
    expect(cellOfPoint({ x: 39.9, y: 40 }, 40)).toStrictEqual({ x: 0, y: 1 });
    expect(cellOfPoint({ x: 85, y: 125 }, 40)).toStrictEqual({ x: 2, y: 3 });
  });

  test('may be off the map, behind its corner', () => {
    expect(cellOfPoint({ x: -1, y: -41 }, 40)).toStrictEqual({ x: -1, y: -2 });
  });
});

describe('the cell under a point of the screen', () => {
  const view = { cellPx: 40, x: 10, y: 20 };

  test('is worked out from the origin of the map on screen and the origin of the frame', () => {
    expect(
      cellUnder(view, { x: 100, y: 200 }, { x: 100 + 10 + 85, y: 200 + 20 + 41 }),
    ).toStrictEqual({
      x: 2,
      y: 1,
    });
  });

  test('may be off the map', () => {
    expect(cellUnder(view, { x: 0, y: 0 }, { x: 0, y: 0 })).toStrictEqual({ x: -1, y: -1 });
  });
});
