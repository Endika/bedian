// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  browserCutter,
  type CutSurface,
  createCutter,
} from '../../../src/infrastructure/image/canvasCutter';

const crop = { sourceX: 10, sourceY: 20, sourceSide: 100, size: 256 };
const blob = new Blob(['x'], { type: 'image/png' });
const image = {} as CanvasImageSource;

function surfaceOf(drawn: boolean, written: Blob | null) {
  const log: unknown[] = [];
  const sizes: number[] = [];
  const surface: CutSurface = {
    draw(picture, from, size) {
      log.push({ picture, from, size });
      return drawn;
    },
    async toBlob(type) {
      log.push({ type });
      return written;
    },
  };
  return {
    cutter: createCutter({
      surface: (size) => {
        sizes.push(size);
        return surface;
      },
    }),
    log,
    sizes,
  };
}

describe('the portrait cutter', () => {
  test('draws the square the crop says on a canvas of its size and writes a PNG', async () => {
    const { cutter, log, sizes } = surfaceOf(true, blob);
    expect(await cutter(image, crop)).toBe(blob);
    expect(sizes).toStrictEqual([256]);
    expect(log).toStrictEqual([
      { picture: image, from: { x: 10, y: 20, side: 100 }, size: 256 },
      { type: 'image/png' },
    ]);
  });

  test('is nothing when the canvas cannot draw, without writing anything', async () => {
    const { cutter, log } = surfaceOf(false, blob);
    expect(await cutter(image, crop)).toBeNull();
    expect(log).toHaveLength(1);
  });

  test('is nothing when the canvas cannot write the picture', async () => {
    const { cutter } = surfaceOf(true, null);
    expect(await cutter(image, crop)).toBeNull();
  });
});

describe('the cutter of the page', () => {
  const calls: unknown[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    calls.length = 0;
  });

  test('draws on a square canvas and writes its PNG', async () => {
    const written = new Blob(['p'], { type: 'image/png' });
    const context = { drawImage: (...args: unknown[]) => calls.push(args) };
    const kinds = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(context as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      done,
      type,
    ) {
      calls.push([this.width, this.height, type]);
      done(written);
    });
    expect(await browserCutter()(image, crop)).toBe(written);
    expect(calls).toStrictEqual([
      [image, 10, 20, 100, 100, 0, 0, 256, 256],
      [256, 256, 'image/png'],
    ]);
    expect(kinds.mock.calls).toStrictEqual([['2d']]);
  });

  test('is nothing when the canvas has no context', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(await browserCutter()(image, crop)).toBeNull();
  });
});
