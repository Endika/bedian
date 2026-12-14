import { describe, expect, test } from 'vitest';
import { centerOn } from '../../../../src/application/board/table/centerView';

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
