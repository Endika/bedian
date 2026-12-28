import { describe, expect, test } from 'vitest';
import {
  BASE_CELL_PX,
  fitView,
  keepInReach,
} from '../../../../src/application/board/editor/viewport';
import {
  bringIntoView,
  centerOn,
  startView,
} from '../../../../src/application/board/table/centerView';

const screen = { width: 800, height: 600 };

describe('centring the view on a token', () => {
  test('puts the middle of a one cell token in the middle of the screen', () => {
    const view = centerOn({ cellPx: 32, x: 0, y: 0 }, { x: 20, y: 15, size: 1 }, screen);
    expect(view).toStrictEqual({ cellPx: 32, x: 400 - 20.5 * 32, y: 300 - 15.5 * 32 });
  });
});

describe('the view the table starts with', () => {
  const token = { x: 20, y: 15, size: 1 };

  test('is the whole map when it shows at a readable size, with or without a token', () => {
    const small = { width: 10, height: 8 };
    expect(startView(small, token, screen, null)).toStrictEqual(fitView(small, screen));
    expect(startView(small, null, screen, null)).toStrictEqual(fitView(small, screen));
    const inset = { top: 100, right: 0, bottom: 0, left: 0 };
    expect(startView(small, null, screen, null, inset)).toStrictEqual(
      fitView(small, screen, inset),
    );
    expect(fitView(small, screen).cellPx).toBeGreaterThanOrEqual(BASE_CELL_PX);
  });

  test('is the whole map when its cells come out at exactly the readable size', () => {
    const square = { width: 368, height: 368 };
    const map = { width: 10, height: 10 };
    expect(fitView(map, square).cellPx).toBe(BASE_CELL_PX);
    expect(startView(map, token, square, null)).toStrictEqual(fitView(map, square));
  });

  test('is the whole map when there is no token, however large it is', () => {
    const large = { width: 60, height: 60 };
    expect(startView(large, null, screen, null)).toStrictEqual(fitView(large, screen));
  });

  test('is a readable zoom around the token when the whole map would be too small', () => {
    const large = { width: 60, height: 60 };
    expect(fitView(large, screen).cellPx).toBeLessThan(BASE_CELL_PX);
    expect(startView(large, token, screen, null)).toStrictEqual({
      cellPx: BASE_CELL_PX,
      x: 400 - 20.5 * BASE_CELL_PX,
      y: 300 - 15.5 * BASE_CELL_PX,
    });
  });

  describe('when the screen was already measured', () => {
    const map = { width: 30, height: 30 };
    const phone = { width: 320, height: 560 };

    test('starts again when the width changes', () => {
      expect(startView(map, token, phone, { width: 360, height: 560 })).toStrictEqual(
        startView(map, token, phone, null),
      );
    });

    test('starts again when the phone turns, though the width is the same', () => {
      const turned = { width: 400, height: 300 };
      expect(startView(map, token, turned, { width: 400, height: 500 })).toStrictEqual(
        startView(map, token, turned, null),
      );
    });

    test('leaves the view alone when only the height changes, as the bar of the browser does', () => {
      expect(startView(map, token, phone, { width: 320, height: 500 })).toBeNull();
      expect(startView(map, token, phone, phone)).toBeNull();
    });
  });
});

describe('bringing who acts into sight', () => {
  const map = { width: 60, height: 60 };
  const view = { cellPx: 20, x: -200, y: -200 };
  // The screen shows from column 10 to column 50, and from row 10 to row 40.
  const at = (x: number, y: number, size = 1) => bringIntoView(view, { x, y, size }, map, screen);

  test.each([
    ['in the middle', 30, 25, 1],
    ['a cell from the left edge', 11, 25, 1],
    ['a cell from the right edge', 48, 25, 1],
    ['a cell from the top', 30, 11, 1],
    ['a cell from the bottom', 30, 38, 1],
    ['a large one that ends a cell from the edges', 47, 37, 2],
  ])('leaves the map as it is for one %s', (_where, x, y, size) => {
    expect(at(x, y, size)).toBeNull();
  });

  test.each([
    ['at the left edge', 10, 25, 1],
    ['at the right edge', 49, 25, 1],
    ['at the top', 30, 10, 1],
    ['at the bottom', 30, 39, 1],
    ['a large one that ends at the edge', 48, 25, 2],
  ])('puts in the middle one %s', (_where, x, y, size) => {
    expect(at(x, y, size)).toStrictEqual(
      keepInReach(centerOn(view, { x, y, size }, screen), map, screen),
    );
  });

  test('waits for the screen to be known', () => {
    expect(bringIntoView(view, { x: 0, y: 0, size: 1 }, map, { width: 0, height: 0 })).toBeNull();
  });
});
