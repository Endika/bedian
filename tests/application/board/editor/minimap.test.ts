import { describe, expect, test } from 'vitest';
import {
  jumpTo,
  minimapFrame,
  viewportOnMinimap,
} from '../../../../src/application/board/editor/minimap';

const screen = { width: 800, height: 600 };

describe('minimapFrame', () => {
  test('a wide map fills the width and keeps its shape', () => {
    expect(minimapFrame({ width: 40, height: 20 }, { width: 160, height: 120 })).toEqual({
      scale: 4,
      width: 160,
      height: 80,
    });
  });

  test('a tall map fills the height', () => {
    expect(minimapFrame({ width: 10, height: 30 }, { width: 160, height: 120 })).toEqual({
      scale: 4,
      width: 40,
      height: 120,
    });
  });
});

describe('viewportOnMinimap', () => {
  const frame = { scale: 4, width: 160, height: 80 };

  test('the part on the screen, in minimap pixels', () => {
    expect(viewportOnMinimap({ cellPx: 40, x: -400, y: -200 }, screen, frame)).toEqual({
      x: 40,
      y: 20,
      width: 80,
      height: 60,
    });
  });

  test('the bottom edge follows the screen when it ends inside the map', () => {
    expect(viewportOnMinimap({ cellPx: 40, x: -400, y: -100 }, screen, frame)).toEqual({
      x: 40,
      y: 10,
      width: 80,
      height: 60,
    });
  });
});

describe('jumpTo', () => {
  test('puts the point clicked in the middle of the screen, at the same zoom', () => {
    const frame = { scale: 4, width: 160, height: 80 };
    expect(jumpTo({ cellPx: 40, x: 0, y: 0 }, screen, frame, { x: 80, y: 40 })).toEqual({
      cellPx: 40,
      x: -400,
      y: -100,
    });
  });
});
