import { describe, expect, test } from 'vitest';
import {
  BASE_CELL_PX,
  clampCellPx,
  FIT_PADDING,
  fitView,
  joinInsets,
  KEEP_IN_VIEW,
  keepInReach,
  MAX_CELL_PX,
  MIN_CELL_PX,
  NO_INSET,
  panBy,
  pinchView,
  REVEAL_MARGIN,
  revealCell,
  stepZoom,
  toMap,
  visibleWindow,
  wheelFactor,
  wholeInSight,
  ZOOM_STEP,
  zoomAround,
  zoomBy,
  zoomKey,
  zoomPercent,
} from '../../../../src/application/board/editor/viewport';

const view = { cellPx: 32, x: 100, y: 50 };
const screen = { width: 800, height: 600 };
const map = { width: 20, height: 10 };

describe('limits', () => {
  test('are the C8 ones, with 32 px as 100 %', () => {
    expect([MIN_CELL_PX, MAX_CELL_PX, BASE_CELL_PX]).toEqual([12, 72, 32]);
    expect([ZOOM_STEP, FIT_PADDING, KEEP_IN_VIEW, REVEAL_MARGIN]).toEqual([1.25, 24, 48, 16]);
  });

  test('clampCellPx keeps a size within them and leaves one inside alone', () => {
    expect(clampCellPx(11.9)).toBe(12);
    expect(clampCellPx(12)).toBe(12);
    expect(clampCellPx(40.5)).toBe(40.5);
    expect(clampCellPx(72)).toBe(72);
    expect(clampCellPx(72.1)).toBe(72);
  });

  test('zoomPercent reads the cell against 32 px, rounded', () => {
    expect(zoomPercent(32)).toBe(100);
    expect(zoomPercent(16)).toBe(50);
    expect(zoomPercent(40)).toBe(125);
    expect(zoomPercent(12)).toBe(38);
    expect(zoomPercent(33)).toBe(103);
  });
});

describe('toMap', () => {
  test('takes the corner of the map off the screen point', () => {
    expect(toMap(view, { x: 164, y: 82 })).toEqual({ x: 64, y: 32 });
  });
});

describe('zooming', () => {
  test('around a point keeps the map point under it in place', () => {
    const anchor = { x: 164, y: 82 };
    const next = zoomAround(view, 64, anchor);
    expect(next).toEqual({ cellPx: 64, x: 36, y: 18 });
    const before = toMap(view, anchor);
    const after = toMap(next, anchor);
    expect(after.x / next.cellPx).toBeCloseTo(before.x / view.cellPx);
    expect(after.y / next.cellPx).toBeCloseTo(before.y / view.cellPx);
  });

  test('is held at the limits, and the anchor still stays put', () => {
    expect(zoomAround(view, 500, { x: 100, y: 50 })).toEqual({ cellPx: 72, x: 100, y: 50 });
    expect(zoomAround(view, 1, { x: 0, y: 0 })).toEqual({ cellPx: 12, x: 37.5, y: 18.75 });
  });

  test('by a factor multiplies the cell', () => {
    expect(zoomBy(view, 0.5, { x: 100, y: 50 })).toEqual({ cellPx: 16, x: 100, y: 50 });
  });

  test('a step goes in or out by 1.25 around the middle of the screen', () => {
    expect(stepZoom({ cellPx: 32, x: 400, y: 300 }, 1, screen)).toEqual({
      cellPx: 40,
      x: 400,
      y: 300,
    });
    expect(stepZoom({ cellPx: 40, x: 0, y: 0 }, -1, screen)).toEqual({
      cellPx: 32,
      x: 80,
      y: 60,
    });
  });
});

describe('wheelFactor', () => {
  test('a wheel turned up zooms in and down zooms out, 350 pixels to double', () => {
    expect(wheelFactor(-350, 0)).toBeCloseTo(2);
    expect(wheelFactor(175, 0)).toBeCloseTo(1 / Math.SQRT2);
    expect(wheelFactor(0, 0)).toBe(1);
  });

  test('lines count 16 pixels and pages 400', () => {
    expect(wheelFactor(-3, 1)).toBeCloseTo(2 ** (48 / 350));
    expect(wheelFactor(0.5, 2)).toBeCloseTo(2 ** (-200 / 350));
  });

  test('one event never doubles or halves past the limit', () => {
    expect(wheelFactor(-5000, 0)).toBe(2);
    expect(wheelFactor(5000, 0)).toBe(0.5);
  });
});

describe('keepInReach and panBy', () => {
  test('a view that shows the map is left alone', () => {
    expect(keepInReach(view, map, screen)).toEqual(view);
  });

  test('the map cannot leave by the right or the bottom: 48 px of it stay', () => {
    expect(keepInReach({ cellPx: 32, x: 900, y: 700 }, map, screen)).toEqual({
      cellPx: 32,
      x: 752,
      y: 552,
    });
  });

  test('nor by the left or the top', () => {
    expect(keepInReach({ cellPx: 32, x: -1000, y: -1000 }, map, screen)).toEqual({
      cellPx: 32,
      x: -592,
      y: -272,
    });
  });

  test('the limits themselves are allowed', () => {
    const edge = { cellPx: 32, x: 752, y: -272 };
    expect(keepInReach(edge, map, screen)).toEqual(edge);
  });

  test('a map smaller than what must stay is kept whole', () => {
    const tiny = { width: 1, height: 1 };
    expect(keepInReach({ cellPx: 32, x: -50, y: 900 }, tiny, screen)).toEqual({
      cellPx: 32,
      x: 0,
      y: 568,
    });
  });

  test('panBy moves by the drag and then keeps the map in reach', () => {
    expect(panBy(view, 20, -10, map, screen)).toEqual({ cellPx: 32, x: 120, y: 40 });
    expect(panBy(view, 5000, 0, map, screen)).toEqual({ cellPx: 32, x: 752, y: 50 });
  });
});

describe('fitView', () => {
  test('takes the biggest whole cell that leaves 24 px around, and centres', () => {
    expect(fitView(map, screen)).toEqual({ cellPx: 37, x: 30, y: 115 });
  });

  test('fits and centres in what the inset leaves free', () => {
    const inset = { top: 100, right: 20, bottom: 30, left: 60 };
    const free = { width: screen.width - 80, height: screen.height - 130 };
    const plain = fitView(map, free);
    expect(fitView(map, screen, inset)).toEqual({
      cellPx: plain.cellPx,
      x: plain.x + 60,
      y: plain.y + 100,
    });
    expect(fitView(map, screen, NO_INSET)).toEqual(fitView(map, screen));
  });

  test('the tighter side decides', () => {
    expect(fitView({ width: 10, height: 20 }, screen)).toEqual({ cellPx: 27, x: 265, y: 30 });
  });

  test('stays within the limits', () => {
    expect(fitView({ width: 5, height: 5 }, screen).cellPx).toBe(72);
    expect(fitView({ width: 60, height: 60 }, screen)).toEqual({ cellPx: 12, x: 40, y: -60 });
  });

  test('rounds the corner to whole pixels', () => {
    expect(fitView({ width: 7, height: 7 }, { width: 301, height: 301 })).toEqual({
      cellPx: 36,
      x: 25,
      y: 25,
    });
  });
});

describe('pinchView', () => {
  const start = { cellPx: 32, x: 0, y: 0 };

  test('spreading the fingers to twice the distance doubles the cell around where they met', () => {
    const next = pinchView(
      start,
      [
        { x: 100, y: 100 },
        { x: 200, y: 100 },
      ],
      [
        { x: 50, y: 100 },
        { x: 250, y: 100 },
      ],
    );
    expect(next).toEqual({ cellPx: 64, x: -150, y: -100 });
  });

  test('moving both fingers together pans by their midpoint', () => {
    const next = pinchView(
      start,
      [
        { x: 100, y: 100 },
        { x: 200, y: 100 },
      ],
      [
        { x: 130, y: 80 },
        { x: 230, y: 80 },
      ],
    );
    expect(next).toEqual({ cellPx: 32, x: 30, y: -20 });
  });

  test('fingers that started on the same spot only pan', () => {
    const next = pinchView(
      start,
      [
        { x: 10, y: 10 },
        { x: 10, y: 10 },
      ],
      [
        { x: 0, y: 30 },
        { x: 40, y: 30 },
      ],
    );
    expect(next).toEqual({ cellPx: 32, x: 10, y: 20 });
  });
});

describe('visibleWindow', () => {
  test('the cells under the screen, from the first partly shown to the last', () => {
    expect(visibleWindow({ cellPx: 32, x: -40, y: -70 }, map, { width: 200, height: 100 })).toEqual(
      { column0: 1, column1: 8, row0: 2, row1: 6 },
    );
  });

  test('clipped to the map on every side', () => {
    expect(visibleWindow(view, map, screen)).toEqual({
      column0: 0,
      column1: 20,
      row0: 0,
      row1: 10,
    });
  });

  test('a cell that ends where the screen begins is left out, one that starts where it ends too', () => {
    expect(visibleWindow({ cellPx: 10, x: -20, y: -30 }, map, { width: 50, height: 40 })).toEqual({
      column0: 2,
      column1: 7,
      row0: 3,
      row1: 7,
    });
  });
});

describe('zoomKey', () => {
  test('+ and = zoom in, - and _ out, 0 fits, the rest are not zoom keys', () => {
    expect(['+', '=', '-', '_', '0', 'a', '1'].map(zoomKey)).toEqual([
      'in',
      'in',
      'out',
      'out',
      'fit',
      null,
      null,
    ]);
  });
});

describe('revealCell', () => {
  const at = { cellPx: 32, x: 0, y: 0 };

  test('a cell in view leaves the view as it is', () => {
    expect(revealCell(at, { x: 2, y: 2 }, screen)).toBe(at);
  });

  test('a cell past the right and bottom brings it in with 16 px of room', () => {
    expect(revealCell(at, { x: 30, y: 20 }, screen)).toEqual({ cellPx: 32, x: -208, y: -88 });
  });

  test('a cell past the left and top brings it in with 16 px of room', () => {
    expect(revealCell({ cellPx: 32, x: -320, y: -320 }, { x: 5, y: 4 }, screen)).toEqual({
      cellPx: 32,
      x: -144,
      y: -112,
    });
  });

  test('a cell wider than the screen, with its near side at the margin, still moves', () => {
    const wide = { cellPx: 100, x: 16, y: 16 };
    expect(revealCell(wide, { x: 0, y: 0 }, { width: 100, height: 100 })).toEqual({
      cellPx: 100,
      x: -16,
      y: -16,
    });
  });

  test('a view that moves on one axis keeps the other as it was', () => {
    expect(revealCell(at, { x: 30, y: 2 }, screen)).toEqual({ cellPx: 32, x: -208, y: 0 });
    expect(revealCell(at, { x: 2, y: 20 }, screen)).toEqual({ cellPx: 32, x: 0, y: -88 });
  });

  test('a cell right at the edge of the chrome still gets its room', () => {
    const inset = { top: 60, right: 300, bottom: 40, left: 50 };
    const touching = { cellPx: 32, x: 50, y: 60 };
    expect(revealCell(touching, { x: 0, y: 0 }, screen, inset)).toEqual({
      cellPx: 32,
      x: 66,
      y: 76,
    });
  });

  test('keeps the cell clear of the chrome along each side', () => {
    const inset = { top: 60, right: 300, bottom: 40, left: 50 };
    expect(revealCell(at, { x: 0, y: 0 }, screen, inset)).toEqual({ cellPx: 32, x: 66, y: 76 });
    expect(revealCell(at, { x: 15, y: 17 }, screen, inset)).toEqual({
      cellPx: 32,
      x: 800 - 300 - 16 - 16 * 32,
      y: 600 - 40 - 16 - 18 * 32,
    });
    const clear = { cellPx: 32, x: 66, y: 76 };
    expect(revealCell(clear, { x: 0, y: 0 }, screen, inset)).toBe(clear);
  });

  test('exactly at the room on each side it does not move', () => {
    const near = { cellPx: 32, x: 16, y: 16 };
    expect(revealCell(near, { x: 0, y: 0 }, screen)).toBe(near);
    const far = { cellPx: 32, x: 0, y: 0 };
    expect(revealCell(far, { x: 24, y: 17 }, { width: 816, height: 592 })).toBe(far);
  });
});

describe('joinInsets', () => {
  const a = { top: 60, right: 0, bottom: 40, left: 50 };

  test('takes the larger room along each side', () => {
    expect(joinInsets(a, { top: 0, right: 300, bottom: 20, left: 0 })).toEqual({
      top: 60,
      right: 300,
      bottom: 40,
      left: 50,
    });
    expect(joinInsets(a, { top: 70, right: 0, bottom: 0, left: 60 })).toEqual({
      top: 70,
      right: 0,
      bottom: 40,
      left: 60,
    });
  });

  test('is the first itself when the second takes no more room', () => {
    expect(joinInsets(a, NO_INSET)).toBe(a);
    expect(joinInsets(a, { ...a })).toBe(a);
  });
});

describe('wholeInSight', () => {
  const inset = { top: 60, right: 300, bottom: 40, left: 50 };
  const size = { width: 10, height: 5 };

  test('is true when every side of the map is inside the room left, give or take a pixel', () => {
    expect(wholeInSight({ cellPx: 40, x: 50, y: 60 }, size, screen, inset)).toBe(true);
    expect(wholeInSight({ cellPx: 40, x: 49, y: 59 }, size, screen, inset)).toBe(true);
    expect(wholeInSight({ cellPx: 40, x: 101, y: 361 }, size, screen, inset)).toBe(true);
  });

  test('is false when any side of the map is under the chrome', () => {
    expect(wholeInSight({ cellPx: 40, x: 48, y: 60 }, size, screen, inset)).toBe(false);
    expect(wholeInSight({ cellPx: 40, x: 50, y: 58 }, size, screen, inset)).toBe(false);
    expect(wholeInSight({ cellPx: 40, x: 102, y: 60 }, size, screen, inset)).toBe(false);
    expect(wholeInSight({ cellPx: 40, x: 50, y: 362 }, size, screen, inset)).toBe(false);
  });
});
