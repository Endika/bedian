import { describe, expect, test } from 'vitest';
import {
  BASE_CELL_PX,
  fitView,
  keepInReach,
} from '../../../../src/application/board/editor/viewport';
import { centerOn, startView } from '../../../../src/application/board/table/centerView';

const screen = { width: 800, height: 600 };

describe('centring the view on a token', () => {
  test('puts the middle of a one cell token in the middle of the screen', () => {
    const view = centerOn({ cellPx: 32, x: 0, y: 0 }, { x: 20, y: 15, size: 1 }, screen);
    expect(view).toStrictEqual({ cellPx: 32, x: 400 - 20.5 * 32, y: 300 - 15.5 * 32 });
  });

  test('a big token is centred on the middle of its whole space', () => {
    const view = centerOn({ cellPx: 16, x: 0, y: 0 }, { x: 10, y: 8, size: 4 }, screen);
    expect(view).toStrictEqual({ cellPx: 16, x: 400 - 12 * 16, y: 300 - 10 * 16 });
  });

  test('keeps the zoom it had', () => {
    expect(centerOn({ cellPx: 50, x: 9, y: 9 }, { x: 20, y: 15, size: 1 }, screen).cellPx).toBe(50);
  });
});

describe('the view the table starts with', () => {
  const token = { x: 20, y: 15, size: 1 };

  test('is the whole map when it shows at a readable size, with or without a token', () => {
    const small = { width: 10, height: 8 };
    expect(startView(small, token, screen, null)).toStrictEqual(fitView(small, screen));
    expect(startView(small, null, screen, null)).toStrictEqual(fitView(small, screen));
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

  test('keeps the map in reach when the token stands by an edge', () => {
    const large = { width: 60, height: 60 };
    const corner = startView(large, { x: 0, y: 0, size: 1 }, screen, null);
    expect(corner).toStrictEqual(
      keepInReach(
        centerOn({ cellPx: BASE_CELL_PX, x: 0, y: 0 }, { x: 0, y: 0, size: 1 }, screen),
        large,
        screen,
      ),
    );
    expect(corner?.x).toBeLessThan(400);
  });

  test('puts a phone of 320 pixels on the token with cells of at least 32 pixels', () => {
    const phone = { width: 320, height: 560 };
    const view = startView({ width: 30, height: 30 }, token, phone, null);
    expect(view?.cellPx).toBeGreaterThanOrEqual(32);
    expect((view?.x ?? 0) + 20.5 * (view?.cellPx ?? 0)).toBe(160);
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

    test('takes a square screen for a landscape one, so growing flatter from it is not a turn', () => {
      expect(
        startView(map, token, { width: 400, height: 300 }, { width: 400, height: 400 }),
      ).toBeNull();
    });
  });
});
