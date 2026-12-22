// @vitest-environment jsdom
import { describe, expect, test, vi } from 'vitest';
import type { ImageSource } from '../../../src/application/assets/ImageEncoder';
import {
  type Bitmap,
  type BrowserScope,
  browserEncoder,
  browserEnv,
  createCanvasEncoder,
  type EncoderEnv,
  type EncodeSurface,
  type ResizeHint,
} from '../../../src/infrastructure/image/canvasEncoder';

const sourceOf = (bytes: Uint8Array): ImageSource => ({
  size: bytes.length,
  head: async (length) => bytes.subarray(0, length),
  all: async () => bytes,
});

const readBlob = (blob: Blob): Promise<number[]> =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve([...new Uint8Array(reader.result as ArrayBuffer)]);
    reader.readAsArrayBuffer(blob);
  });

type Rig = {
  env: EncoderEnv;
  hints: ResizeHint[];
  blobs: Blob[];
  drawn: { image: unknown; width: number; height: number }[];
  surfaces: { width: number; height: number }[];
  closed: number;
  released: number;
  encoded: { type: string; quality: number }[];
};

function rig(options: {
  bitmap?: { width: number; height: number };
  noSurface?: boolean;
  blob?: Blob | null;
  decodeFails?: boolean;
}): Rig {
  const state: Rig = {
    hints: [],
    blobs: [],
    drawn: [],
    surfaces: [],
    closed: 0,
    released: 0,
    encoded: [],
    env: undefined as never,
  };
  const picture = { name: 'decoded picture' } as unknown as CanvasImageSource;
  state.env = {
    async decode(blob, hint) {
      state.blobs.push(blob);
      state.hints.push(hint);
      if (options.decodeFails) throw new Error('cannot decode');
      const bitmap: Bitmap = {
        source: picture,
        ...(options.bitmap ?? { width: 100, height: 50 }),
        close: () => {
          state.closed += 1;
        },
      };
      return bitmap;
    },
    surface(width, height) {
      state.surfaces.push({ width, height });
      if (options.noSurface) return null;
      const surface: EncodeSurface = {
        draw: (image, w, h) => state.drawn.push({ image, width: w, height: h }),
        toBlob: async (type, quality) => {
          state.encoded.push({ type, quality });
          return options.blob === undefined ? new Blob([new Uint8Array([7, 8, 9])]) : options.blob;
        },
        release: () => {
          state.released += 1;
        },
      };
      return surface;
    },
  };
  return state;
}

describe('createCanvasEncoder', () => {
  test('hands the bytes of the file to the decoder as a blob', async () => {
    const state = rig({});
    await createCanvasEncoder(state.env).decode(sourceOf(new Uint8Array([1, 2, 3])), 100, 50);
    expect(await readBlob(state.blobs[0] as Blob)).toStrictEqual([1, 2, 3]);
  });

  test('asks the decoder to shrink the width of a landscape picture', async () => {
    const state = rig({});
    await createCanvasEncoder(state.env).decode(sourceOf(new Uint8Array(1)), 100, 50);
    expect(state.hints).toStrictEqual([{ resizeWidth: 100 }]);
  });

  test('asks it to shrink the height of a portrait picture', async () => {
    const state = rig({ bitmap: { width: 50, height: 100 } });
    await createCanvasEncoder(state.env).decode(sourceOf(new Uint8Array(1)), 50, 100);
    expect(state.hints).toStrictEqual([{ resizeHeight: 100 }]);
  });

  test('asks it to shrink the width of a square one', async () => {
    const state = rig({ bitmap: { width: 80, height: 80 } });
    await createCanvasEncoder(state.env).decode(sourceOf(new Uint8Array(1)), 80, 80);
    expect(state.hints).toStrictEqual([{ resizeWidth: 80 }]);
  });

  test('draws what the decoder gave on a canvas of the size asked and frees the bitmap', async () => {
    const state = rig({ bitmap: { width: 100, height: 50 } });
    const image = await createCanvasEncoder(state.env).decode(sourceOf(new Uint8Array(1)), 100, 50);
    expect(state.surfaces).toStrictEqual([{ width: 100, height: 50 }]);
    expect(state.drawn).toStrictEqual([
      { image: expect.objectContaining({ name: 'decoded picture' }), width: 100, height: 50 },
    ]);
    expect(state.closed).toBe(1);
    expect([image.width, image.height]).toStrictEqual([100, 50]);
  });

  test('fits a picture the browser turned (a portrait where a landscape was expected) to the longer side', async () => {
    // a 6000×4000 photo with orientation 6 is 4000×6000 once upright; the target was 2560×1707
    const state = rig({ bitmap: { width: 2560, height: 3840 } });
    const image = await createCanvasEncoder(state.env).decode(
      sourceOf(new Uint8Array(1)),
      2560,
      1707,
    );
    expect(state.surfaces).toStrictEqual([{ width: 1707, height: 2560 }]);
    expect(state.drawn[0]).toMatchObject({ width: 1707, height: 2560 });
    expect([image.width, image.height]).toStrictEqual([1707, 2560]);
  });

  test('never enlarges what the decoder gave', async () => {
    const state = rig({ bitmap: { width: 40, height: 30 } });
    const image = await createCanvasEncoder(state.env).decode(sourceOf(new Uint8Array(1)), 100, 75);
    expect([image.width, image.height]).toStrictEqual([40, 30]);
  });

  test('frees the bitmap and fails when there is no canvas', async () => {
    const state = rig({ noSurface: true });
    await expect(
      createCanvasEncoder(state.env).decode(sourceOf(new Uint8Array(1)), 100, 50),
    ).rejects.toThrow('no canvas to draw on');
    expect(state.closed).toBe(1);
  });

  test('fails when the decoder does', async () => {
    const state = rig({ decodeFails: true });
    await expect(
      createCanvasEncoder(state.env).decode(sourceOf(new Uint8Array(1)), 100, 50),
    ).rejects.toThrow('cannot decode');
    expect(state.surfaces).toStrictEqual([]);
  });

  test('encodes through the canvas with the type and quality asked, and reports what came out', async () => {
    const state = rig({ blob: new Blob([new Uint8Array([7, 8, 9])], { type: 'image/png' }) });
    const image = await createCanvasEncoder(state.env).decode(sourceOf(new Uint8Array(1)), 100, 50);
    const encoded = await image.encode('image/webp', 0.85);
    expect(state.encoded).toStrictEqual([{ type: 'image/webp', quality: 0.85 }]);
    expect(encoded.type).toBe('image/png');
    expect([...encoded.bytes]).toStrictEqual([7, 8, 9]);
  });

  test('fails to encode when the canvas gives nothing', async () => {
    const state = rig({ blob: null });
    const image = await createCanvasEncoder(state.env).decode(sourceOf(new Uint8Array(1)), 100, 50);
    await expect(image.encode('image/webp', 0.5)).rejects.toThrow(
      'the canvas could not encode the picture',
    );
  });

  test('frees the canvas when closed, and only then', async () => {
    const state = rig({});
    const image = await createCanvasEncoder(state.env).decode(sourceOf(new Uint8Array(1)), 100, 50);
    expect(state.released).toBe(0);
    image.close();
    expect(state.released).toBe(1);
  });
});

type Calls = { options: unknown[]; created: string[]; revoked: string[] };

function fakeBitmap() {
  const bitmap = { width: 30, height: 20, close: vi.fn() };
  return bitmap;
}

function scopeOf(
  overrides: Partial<BrowserScope>,
  calls: Calls = { options: [], created: [], revoked: [] },
): BrowserScope {
  const base: BrowserScope = {
    document: {
      createElement: ((name: string) => {
        calls.created.push(name);
        return { src: '', naturalWidth: 12, naturalHeight: 9, decode: async () => {} };
      }) as never,
    },
    URL: {
      createObjectURL: () => 'blob:picture',
      revokeObjectURL: (url) => void calls.revoked.push(url),
    },
  };
  return { ...base, ...overrides };
}

describe('browserEnv decode', () => {
  const blob = new Blob([new Uint8Array([1])]);

  test('asks the browser to shrink, turn upright and use the best resampling, and wraps the bitmap', async () => {
    const bitmap = fakeBitmap();
    const options: unknown[] = [];
    const scope = scopeOf({
      createImageBitmap: (async (_blob: Blob, given?: unknown) => {
        options.push(given);
        return bitmap;
      }) as never,
    });
    const decoded = await browserEnv(scope).decode(blob, { resizeWidth: 640 });
    expect(options).toStrictEqual([
      { resizeWidth: 640, imageOrientation: 'from-image', resizeQuality: 'high' },
    ]);
    expect(decoded.source).toBe(bitmap);
    expect([decoded.width, decoded.height]).toStrictEqual([30, 20]);
    decoded.close();
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  test('passes the blob it was given', async () => {
    const seen: Blob[] = [];
    const scope = scopeOf({
      createImageBitmap: (async (given: Blob) => {
        seen.push(given);
        return fakeBitmap();
      }) as never,
    });
    await browserEnv(scope).decode(blob, { resizeHeight: 64 });
    expect(seen).toStrictEqual([blob]);
  });

  test('asks again without options when the browser refuses them', async () => {
    const bitmap = fakeBitmap();
    const options: unknown[] = [];
    const scope = scopeOf({
      createImageBitmap: (async (_blob: Blob, given?: unknown) => {
        options.push(given);
        if (given) throw new TypeError('imageOrientation is not supported');
        return bitmap;
      }) as never,
    });
    const decoded = await browserEnv(scope).decode(blob, { resizeWidth: 640 });
    expect(options).toHaveLength(2);
    expect(options[1]).toBeUndefined();
    expect(decoded.source).toBe(bitmap);
  });

  test('falls back to an image element when the browser cannot make a bitmap at all', async () => {
    const calls: Calls = { options: [], created: [], revoked: [] };
    const scope = scopeOf(
      {
        createImageBitmap: (async () => {
          throw new Error('no');
        }) as never,
      },
      calls,
    );
    const decoded = await browserEnv(scope).decode(blob, { resizeWidth: 640 });
    expect(calls.created).toStrictEqual(['img']);
    expect([decoded.width, decoded.height]).toStrictEqual([12, 9]);
    expect(calls.revoked).toStrictEqual([]);
    decoded.close();
    expect(calls.revoked).toStrictEqual(['blob:picture']);
  });

  test('uses an image element, with the address of the blob, when there is no createImageBitmap', async () => {
    const element = { src: '', naturalWidth: 7, naturalHeight: 5, decode: vi.fn(async () => {}) };
    const scope = scopeOf({ document: { createElement: (() => element) as never } });
    const decoded = await browserEnv(scope).decode(blob, { resizeWidth: 640 });
    expect(element.src).toBe('blob:picture');
    expect(element.decode).toHaveBeenCalledTimes(1);
    expect(decoded.source).toBe(element);
    expect([decoded.width, decoded.height]).toStrictEqual([7, 5]);
  });

  test('releases the address and fails when the element cannot decode', async () => {
    const calls: Calls = { options: [], created: [], revoked: [] };
    const scope = scopeOf(
      {
        document: {
          createElement: (() => ({
            decode: async () => {
              throw new Error('broken picture');
            },
          })) as never,
        },
      },
      calls,
    );
    await expect(browserEnv(scope).decode(blob, { resizeWidth: 640 })).rejects.toThrow(
      'broken picture',
    );
    expect(calls.revoked).toStrictEqual(['blob:picture']);
  });
});

describe('browserEnv surface', () => {
  function offscreen(hasContext = true) {
    const drawn: unknown[][] = [];
    const converted: unknown[] = [];
    const canvases: { width: number; height: number }[] = [];
    class Offscreen {
      width: number;
      height: number;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
        canvases.push(this);
      }
      getContext(kind: string) {
        expect(kind).toBe('2d');
        return hasContext ? { drawImage: (...args: unknown[]) => drawn.push(args) } : null;
      }
      async convertToBlob(options: unknown) {
        converted.push(options);
        return new Blob([new Uint8Array([1])], { type: 'image/webp' });
      }
    }
    return {
      Offscreen: Offscreen as unknown as NonNullable<BrowserScope['OffscreenCanvas']>,
      drawn,
      converted,
      canvases,
    };
  }

  test('draws on an offscreen canvas of the size asked, where there is one', async () => {
    const { Offscreen, drawn, converted, canvases } = offscreen();
    const surface = browserEnv(scopeOf({ OffscreenCanvas: Offscreen })).surface(640, 480);
    expect(canvases).toStrictEqual([expect.objectContaining({ width: 640, height: 480 })]);
    const picture = {} as CanvasImageSource;
    (surface as EncodeSurface).draw(picture, 320, 240);
    expect(drawn).toStrictEqual([[picture, 0, 0, 320, 240]]);
    const blob = await (surface as EncodeSurface).toBlob('image/webp', 0.7);
    expect(converted).toStrictEqual([{ type: 'image/webp', quality: 0.7 }]);
    expect(blob?.type).toBe('image/webp');
  });

  test('frees an offscreen canvas by making it empty', () => {
    const { Offscreen, canvases } = offscreen();
    const surface = browserEnv(scopeOf({ OffscreenCanvas: Offscreen })).surface(640, 480);
    (surface as EncodeSurface).release();
    expect(canvases[0]?.width).toBe(0);
  });

  test('has no surface when the offscreen canvas gives no context', () => {
    const { Offscreen } = offscreen(false);
    expect(browserEnv(scopeOf({ OffscreenCanvas: Offscreen })).surface(640, 480)).toBeNull();
  });

  function page(hasContext = true) {
    const drawn: unknown[][] = [];
    const asked: unknown[][] = [];
    const canvas = {
      width: 0,
      height: 0,
      getContext: (kind: string) => {
        expect(kind).toBe('2d');
        return hasContext ? { drawImage: (...args: unknown[]) => drawn.push(args) } : null;
      },
      toBlob: (done: (blob: Blob | null) => void, type: string, quality: number) => {
        asked.push([type, quality]);
        done(new Blob([new Uint8Array([2])], { type: 'image/jpeg' }));
      },
    };
    const names: string[] = [];
    const document = {
      createElement: ((name: string) => {
        names.push(name);
        return canvas;
      }) as never,
    };
    return { canvas, document, drawn, asked, names };
  }

  test('draws on a canvas of the page when there is no offscreen one', async () => {
    const { canvas, document, drawn, asked, names } = page();
    const surface = browserEnv(scopeOf({ document })).surface(640, 480) as EncodeSurface;
    expect(names).toStrictEqual(['canvas']);
    expect([canvas.width, canvas.height]).toStrictEqual([640, 480]);
    const picture = {} as CanvasImageSource;
    surface.draw(picture, 320, 240);
    expect(drawn).toStrictEqual([[picture, 0, 0, 320, 240]]);
    const blob = await surface.toBlob('image/jpeg', 0.6);
    expect(asked).toStrictEqual([['image/jpeg', 0.6]]);
    expect(blob?.type).toBe('image/jpeg');
  });

  test('frees a canvas of the page by making it empty', () => {
    const { canvas, document } = page();
    const surface = browserEnv(scopeOf({ document })).surface(640, 480) as EncodeSurface;
    surface.release();
    expect(canvas.width).toBe(0);
  });

  test('has no surface when the canvas of the page gives no context', () => {
    const { document } = page(false);
    expect(browserEnv(scopeOf({ document })).surface(640, 480)).toBeNull();
  });
});

describe('browserEncoder', () => {
  test('is an encoder that works on the page it runs in', () => {
    expect(typeof browserEncoder().decode).toBe('function');
  });
});
