import { describe, expect, test } from 'vitest';
import {
  fitImage,
  IMAGE_PADDING,
  MAX_IMAGE_SCALE,
  panImage,
  pinchImage,
  scaleLimits,
  toImagePoint,
  toScreenPoint,
  zoomImage,
} from '../../../../src/application/board/editor/imageView';
import { KEEP_IN_VIEW } from '../../../../src/application/board/editor/viewport';

const image = { width: 1000, height: 500 };
const box = { width: 832, height: 600 };

describe('constants', () => {
  test('keep 16 px around the picture and magnify it up to 8 times', () => {
    expect(IMAGE_PADDING).toBe(16);
    expect(MAX_IMAGE_SCALE).toBe(8);
  });
});

describe('fitImage', () => {
  test('fits the width of a wide picture and centres it across', () => {
    // (832 - 32) / 1000 = 0.8
    expect(fitImage(image, box)).toStrictEqual({ scale: 0.8, x: 16, y: 100 });
  });

  test('fits the height of a tall picture and centres it along', () => {
    // (600 - 32) / 1000 = 0.568; its width 284 leaves 548 over, 274 on each side
    const view = fitImage({ width: 500, height: 1000 }, box);
    expect(view.scale).toBeCloseTo(0.568, 10);
    expect(view.x).toBeCloseTo(274, 10);
    expect(view.y).toBeCloseTo(16, 10);
  });

  test('magnifies a small picture, but never more than eight times', () => {
    expect(fitImage({ width: 400, height: 100 }, box)).toStrictEqual({ scale: 2, x: 16, y: 200 });
    expect(fitImage({ width: 10, height: 10 }, box)).toStrictEqual({
      scale: 8,
      x: 376,
      y: 260,
    });
  });
});

describe('scaleLimits', () => {
  test('go from half of what fits to eight to one', () => {
    expect(scaleLimits(image, box)).toStrictEqual({ min: 0.4, max: 8 });
  });

  test('never put the minimum above the maximum', () => {
    expect(scaleLimits({ width: 10, height: 10 }, box)).toStrictEqual({ min: 8, max: 8 });
  });
});

describe('toImagePoint and toScreenPoint', () => {
  const view = { scale: 2, x: 30, y: -10 };

  test('turn a point of the screen into one of the picture', () => {
    expect(toImagePoint(view, { x: 130, y: 90 })).toStrictEqual({ x: 50, y: 50 });
  });

  test('turn a point of the picture into one of the screen', () => {
    expect(toScreenPoint(view, { x: 50, y: 50 })).toStrictEqual({ x: 130, y: 90 });
  });
});

describe('zoomImage', () => {
  const limits = { min: 0.4, max: 8 };
  const view = { scale: 1, x: 100, y: 50 };

  test('magnifies around the anchor, which stays on the same point of the picture', () => {
    const next = zoomImage(view, 2, { x: 300, y: 250 }, limits);
    expect(next).toStrictEqual({ scale: 2, x: -100, y: -150 });
    expect(toImagePoint(next, { x: 300, y: 250 })).toStrictEqual(
      toImagePoint(view, { x: 300, y: 250 }),
    );
  });

  test('keeps the anchor in place at the limit too', () => {
    const next = zoomImage({ scale: 4, x: 0, y: 0 }, 4, { x: 100, y: 100 }, limits);
    expect(next).toStrictEqual({ scale: 8, x: -100, y: -100 });
  });
});

describe('panImage', () => {
  const view = { scale: 1, x: 0, y: 0 };

  test('moves the view', () => {
    expect(panImage(view, 30, -20, image, box)).toStrictEqual({ scale: 1, x: 30, y: -20 });
  });

  test('keeps 48 px of the picture in the box on every side', () => {
    expect(KEEP_IN_VIEW).toBe(48);
    expect(panImage(view, -5000, -5000, image, box)).toStrictEqual({
      scale: 1,
      x: 48 - 1000,
      y: 48 - 500,
    });
    expect(panImage(view, 5000, 5000, image, box)).toStrictEqual({
      scale: 1,
      x: 832 - 48,
      y: 600 - 48,
    });
  });

  test('measures the picture at the scale it is shown', () => {
    const zoomed = { scale: 2, x: 0, y: 0 };
    expect(panImage(zoomed, -5000, 0, image, box).x).toBe(48 - 2000);
  });
});

describe('pinchImage', () => {
  const limits = { min: 0.4, max: 8 };
  const start = { scale: 1, x: 0, y: 0 };

  test('zooms by the spread of the fingers around where they met', () => {
    const next = pinchImage(
      start,
      [
        { x: 100, y: 100 },
        { x: 200, y: 100 },
      ],
      [
        { x: 50, y: 100 },
        { x: 250, y: 100 },
      ],
      limits,
    );
    // twice the spread around (150, 100), then the midpoint stays where it was
    expect(next).toStrictEqual({ scale: 2, x: -150, y: -100 });
  });

  test('does not zoom when the fingers started on the same point', () => {
    const next = pinchImage(
      start,
      [
        { x: 100, y: 100 },
        { x: 100, y: 100 },
      ],
      [
        { x: 100, y: 100 },
        { x: 300, y: 100 },
      ],
      limits,
    );
    expect(next.scale).toBe(1);
  });
});
