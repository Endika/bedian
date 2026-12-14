import { describe, expect, test } from 'vitest';
import {
  FOG_ALPHA,
  fogShadeOf,
  GM_FOG_ALPHA,
  isClearCell,
} from '../../../../src/application/board/table/fogShade';

describe('how much the fog covers', () => {
  test('is black where unexplored, dimmed where remembered and clear where seen', () => {
    expect(FOG_ALPHA).toStrictEqual({ unexplored: 255, explored: 90, visible: 0 });
  });

  test('the remembered is dimmer than the unexplored and darker than the seen', () => {
    expect(FOG_ALPHA.explored).toBeGreaterThan(FOG_ALPHA.visible);
    expect(FOG_ALPHA.explored).toBeLessThan(FOG_ALPHA.unexplored);
  });
});

describe('the shade of a map', () => {
  test('has one value per cell by its state, with the size of the map', () => {
    const shade = fogShadeOf(
      ['unexplored', 'explored', 'visible', 'visible', 'explored', 'unexplored'],
      3,
      2,
    );
    expect(shade.width).toBe(3);
    expect(shade.height).toBe(2);
    expect([...shade.alpha]).toStrictEqual([255, 90, 0, 0, 90, 255]);
    expect([...shade.memory]).toStrictEqual([0, 1, 0, 0, 1, 0]);
  });
});

describe('a clear cell', () => {
  const shade = fogShadeOf(
    ['unexplored', 'explored', 'visible', 'visible', 'explored', 'unexplored'],
    3,
    2,
  );

  test('is one the party sees, found by its row and column', () => {
    expect(isClearCell(shade, { x: 2, y: 0 })).toBe(true);
    expect(isClearCell(shade, { x: 0, y: 1 })).toBe(true);
  });

  test('is neither one it remembers nor one it never saw', () => {
    expect(isClearCell(shade, { x: 1, y: 0 })).toBe(false);
    expect(isClearCell(shade, { x: 0, y: 0 })).toBe(false);
    expect(isClearCell(shade, { x: 1, y: 1 })).toBe(false);
  });
});

describe('the fog of the game master', () => {
  test('is fainter than the party, and clear where the party sees', () => {
    expect(GM_FOG_ALPHA).toStrictEqual({ unexplored: 110, explored: 60, visible: 0 });
  });

  test('shades a map with it when asked to', () => {
    expect(
      fogShadeOf(['unexplored', 'explored', 'visible'], 3, 1, GM_FOG_ALPHA).alpha,
    ).toStrictEqual(Uint8ClampedArray.from([110, 60, 0]));
  });
});
