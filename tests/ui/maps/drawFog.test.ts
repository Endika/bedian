import { describe, expect, test } from 'vitest';
import { fogShadeOf } from '../../../src/application/board/table/fogShade';
import {
  drawHardFog,
  drawSoftFog,
  hiddenRects,
  paintFog,
  SOFT_SCALE,
  softenFog,
} from '../../../src/ui/maps/drawFog';
import { PALETTE, recordingContext } from './fakeContext';

const shade = fogShadeOf(
  ['unexplored', 'explored', 'visible', 'unexplored', 'visible', 'explored'],
  3,
  2,
);

describe('paintFog', () => {
  test('paints each covered cell as strong as its shade, leaving the clear ones alone', () => {
    const ctx = recordingContext();
    paintFog(ctx, shade, PALETTE, 10);
    const squares = ctx.calls.filter((call) => call.name === 'fillRect');
    expect(squares.map((call) => call.args)).toStrictEqual([
      [0, 0, 10, 10],
      [10, 0, 10, 10],
      [0, 10, 10, 10],
      [20, 10, 10, 10],
    ]);
    expect(squares.map((call) => call.alpha)).toStrictEqual([1, 90 / 255, 1, 90 / 255]);
    expect(squares.every((call) => call.fillStyle === 'fog')).toBe(true);
  });

  test('by night veils the remembered with its own strength, and the unexplored as ever', () => {
    const ctx = recordingContext();
    paintFog(ctx, shade, PALETTE, 10, true);
    const squares = ctx.calls.filter((call) => call.name === 'fillRect');
    expect(squares.map((call) => call.alpha)).toStrictEqual([1, 120 / 255, 1, 120 / 255]);
  });

  test('leaves the context as it found it', () => {
    const ctx = recordingContext();
    paintFog(ctx, shade, PALETTE, 1);
    expect(ctx.calls[0]?.name).toBe('save');
    expect(ctx.calls.at(-1)?.name).toBe('restore');
    expect(ctx.globalAlpha).toBe(1);
  });
});

describe('softenFog', () => {
  test('stretches the mask with smoothing on, so that the edges become gradients', () => {
    const ctx = recordingContext();
    const mask = { mask: true } as unknown as CanvasImageSource;
    softenFog(ctx, mask, shade);
    expect(SOFT_SCALE).toBe(4);
    const stretch = ctx.calls.find((call) => call.name === 'drawImage');
    expect(stretch?.args).toStrictEqual([mask, 0, 0, 12, 8]);
    expect(stretch?.smoothing).toBe('high');
    expect(ctx.calls.find((call) => call.name === 'clearRect')?.args).toStrictEqual([0, 0, 12, 8]);
    expect(ctx.imageSmoothingQuality).toBe('low');
  });
});

describe('drawSoftFog', () => {
  test('lays the softened fog over the whole map, whatever the zoom', () => {
    const ctx = recordingContext();
    const soft = { soft: true } as unknown as CanvasImageSource;
    drawSoftFog(ctx, soft, shade, 32);
    const lay = ctx.calls.find((call) => call.name === 'drawImage');
    expect(lay?.args).toStrictEqual([soft, 0, 0, 96, 64]);
    expect(lay?.smoothing).toBe('high');
    expect(ctx.imageSmoothingQuality).toBe('low');
  });
});

describe('hiddenRects', () => {
  test('are the unexplored cells only, not the remembered, the clear or the faint fog of the game master', () => {
    expect(hiddenRects(shade)).toEqual([{ x: 0, y: 0, width: 1, height: 2 }]);
    const master = fogShadeOf(['unexplored', 'explored'], 2, 1, {
      unexplored: 110,
      explored: 60,
      visible: 0,
    });
    expect(hiddenRects(master)).toEqual([]);
  });
});

describe('drawHardFog', () => {
  test('after the soft layer, covers each unexplored cell of a clear, unexplored, unexplored row in full', () => {
    const row = fogShadeOf(['visible', 'unexplored', 'unexplored'], 3, 1);
    const ctx = recordingContext();
    drawSoftFog(ctx, { soft: true } as unknown as CanvasImageSource, row, 10);
    drawHardFog(ctx, hiddenRects(row), PALETTE, 10);
    const names = ctx.calls.map((call) => call.name);
    expect(names.indexOf('fillRect')).toBeGreaterThan(names.indexOf('drawImage'));
    const squares = ctx.calls.filter((call) => call.name === 'fillRect');
    expect(squares.map((call) => call.args)).toStrictEqual([[10, 0, 20, 10]]);
    expect(squares.every((call) => call.alpha === 1 && call.fillStyle === 'fog')).toBe(true);
  });

  test('scales the blocks to the zoom, and leaves the context as it found it', () => {
    const ctx = recordingContext();
    ctx.globalAlpha = 0.5;
    drawHardFog(ctx, [{ x: 2, y: 3, width: 4, height: 5 }], PALETTE, 7);
    expect(ctx.calls.find((call) => call.name === 'fillRect')?.args).toStrictEqual([
      14, 21, 28, 35,
    ]);
    expect(ctx.globalAlpha).toBe(0.5);
    expect(ctx.calls.at(-1)?.name).toBe('restore');
  });
});
