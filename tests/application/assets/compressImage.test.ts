import { describe, expect, test } from 'vitest';
import {
  type CompressResult,
  compressImage,
  fitWithin,
  inspectImage,
  MAX_INPUT_BYTES,
  MAX_INPUT_PIXELS,
} from '../../../src/application/assets/compressImage';
import type {
  DecodedImage,
  EncodedImage,
  ImageEncoder,
  ImageSource,
  OutputType,
} from '../../../src/application/assets/ImageEncoder';

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const be16 = (n: number) => [n >> 8, n & 0xff];

const pngHeader = (width: number, height: number) =>
  new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...be32(13),
    ...ascii('IHDR'),
    ...be32(width),
    ...be32(height),
    8,
    6,
    0,
    0,
    0,
  ]);

const jpegHeader = (width: number, height: number) =>
  new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xc0,
    ...be16(17),
    8,
    ...be16(height),
    ...be16(width),
    3,
    1,
    0x22,
    0,
  ]);

type Calls = {
  head: number[];
  decode: { width: number; height: number }[];
  encode: { type: OutputType; quality: number }[];
  closed: number;
  allCalled: number;
};

type Behaviour = {
  /** The size of an encoded picture, from its type, quality and the decode it comes from. */
  size?: (type: OutputType, quality: number, decode: number) => number;
  /** What the encoder reports as the type of what it wrote. */
  reports?: (type: OutputType) => string;
  decodeError?: boolean;
  encodeError?: boolean;
  actual?: { width: number; height: number };
};

function setup(header: Uint8Array, behaviour: Behaviour = {}, size = header.length) {
  const calls: Calls = { head: [], decode: [], encode: [], closed: 0, allCalled: 0 };
  const source: ImageSource = {
    size,
    async head(length) {
      calls.head.push(length);
      return header.subarray(0, length);
    },
    async all() {
      calls.allCalled += 1;
      return header;
    },
  };
  const encoder: ImageEncoder = {
    async decode(_source, width, height) {
      calls.decode.push({ width, height });
      if (behaviour.decodeError) throw new Error('boom');
      const decode = calls.decode.length;
      const image: DecodedImage = {
        width: behaviour.actual?.width ?? width,
        height: behaviour.actual?.height ?? height,
        async encode(type, quality): Promise<EncodedImage> {
          calls.encode.push({ type, quality });
          if (behaviour.encodeError) throw new Error('boom');
          const bytes = new Uint8Array(behaviour.size?.(type, quality, decode) ?? 1000);
          return { bytes, type: behaviour.reports ? behaviour.reports(type) : type };
        },
        close() {
          calls.closed += 1;
        },
      };
      return image;
    },
  };
  return { source, encoder, calls };
}

const failure = (error: string): CompressResult => ({ ok: false, error }) as CompressResult;

describe('fitWithin', () => {
  test('shrinks the longest side to the limit and keeps the proportions', () => {
    expect(fitWithin({ width: 6000, height: 4000 }, 2560)).toStrictEqual({
      width: 2560,
      height: 1707,
    });
    expect(fitWithin({ width: 4000, height: 6000 }, 2560)).toStrictEqual({
      width: 1707,
      height: 2560,
    });
    expect(fitWithin({ width: 3000, height: 3000 }, 1000)).toStrictEqual({
      width: 1000,
      height: 1000,
    });
  });

  test('never enlarges, and a side is never less than one pixel', () => {
    expect(fitWithin({ width: 2560, height: 100 }, 2560)).toStrictEqual({
      width: 2560,
      height: 100,
    });
    expect(fitWithin({ width: 800, height: 600 }, 2560)).toStrictEqual({ width: 800, height: 600 });
    expect(fitWithin({ width: 40_000, height: 1 }, 2560)).toStrictEqual({ width: 2560, height: 1 });
  });
});

describe('inspectImage', () => {
  test('tells the size the header declares, and reads nothing else', async () => {
    const { source, calls } = setup(pngHeader(640, 480));
    expect(await inspectImage(source)).toStrictEqual({
      ok: true,
      size: { width: 640, height: 480 },
    });
    expect(calls).toStrictEqual({
      head: [262_144],
      decode: [],
      encode: [],
      closed: 0,
      allCalled: 0,
    });
  });

  test('reads a JPEG too', async () => {
    const { source } = setup(jpegHeader(300, 200));
    expect(await inspectImage(source)).toStrictEqual({
      ok: true,
      size: { width: 300, height: 200 },
    });
  });

  test.each([
    ['too heavy', pngHeader(10, 10), MAX_INPUT_BYTES + 1, 'too_heavy'],
    [
      'a type that is not accepted',
      new Uint8Array(ascii('GIF89a\u0001\u0000')),
      undefined,
      'unsupported_type',
    ],
    [
      'a header with no size',
      new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 2]),
      undefined,
      'unreadable',
    ],
    ['too many pixels', pngHeader(8001, 5000), undefined, 'too_many_pixels'],
  ] as const)('refuses a file that is %s', async (_name, header, size, error) => {
    const { source } = setup(header, {}, size);
    expect(await inspectImage(source)).toStrictEqual({ ok: false, error });
  });
});

describe('compressImage refusals', () => {
  test('a file heavier than 25 MB is refused without reading anything', async () => {
    const { source, encoder, calls } = setup(pngHeader(10, 10), {}, MAX_INPUT_BYTES + 1);
    expect(await compressImage(source, encoder)).toStrictEqual(failure('too_heavy'));
    expect(calls).toStrictEqual({ head: [], decode: [], encode: [], closed: 0, allCalled: 0 });
  });

  test('a file of exactly 25 MB is read', async () => {
    const { source, encoder, calls } = setup(pngHeader(10, 10), {}, MAX_INPUT_BYTES);
    const result = await compressImage(source, encoder);
    expect(result.ok).toBe(true);
    expect(calls.head).toStrictEqual([262_144]);
  });

  test('25 MB is 25 MiB and the pixel limit is forty million', () => {
    expect(MAX_INPUT_BYTES).toBe(26_214_400);
    expect(MAX_INPUT_PIXELS).toBe(40_000_000);
  });

  test('a PNG of 100 megapixels is refused from its header, before any decode', async () => {
    const { source, encoder, calls } = setup(pngHeader(10_000, 10_000));
    expect(await compressImage(source, encoder)).toStrictEqual(failure('too_many_pixels'));
    expect(calls.decode).toStrictEqual([]);
    expect(calls.allCalled).toBe(0);
  });

  test('the pixel limit is inclusive: forty million passes, one more does not', async () => {
    const fits = setup(pngHeader(8000, 5000));
    expect((await compressImage(fits.source, fits.encoder)).ok).toBe(true);
    const over = setup(pngHeader(8001, 5000));
    expect(await compressImage(over.source, over.encoder)).toStrictEqual(
      failure('too_many_pixels'),
    );
  });

  test('the area is width times height, not their sum', async () => {
    const { source, encoder } = setup(pngHeader(40_000, 1001));
    expect(await compressImage(source, encoder)).toStrictEqual(failure('too_many_pixels'));
    const thin = setup(pngHeader(40_000, 1000));
    expect((await compressImage(thin.source, thin.encoder)).ok).toBe(true);
  });

  test.each([
    ['an SVG', ascii('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>')],
    ['a GIF', ascii('GIF89a\u0001\u0000\u0001\u0000')],
    ['a HEIC', [0, 0, 0, 24, ...ascii('ftypheic'), 0, 0, 0, 0]],
    ['nothing', []],
  ])('%s is not an accepted type', async (_name, content) => {
    const { source, encoder, calls } = setup(new Uint8Array(content));
    expect(await compressImage(source, encoder)).toStrictEqual(failure('unsupported_type'));
    expect(calls.decode).toStrictEqual([]);
  });

  test('a file that says it is an image by the signature but has no readable size is unreadable', async () => {
    const { source, encoder, calls } = setup(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 2]));
    expect(await compressImage(source, encoder)).toStrictEqual(failure('unreadable'));
    expect(calls.decode).toStrictEqual([]);
  });

  test('a decode that fails is unreadable', async () => {
    const { source, encoder, calls } = setup(pngHeader(10, 10), { decodeError: true });
    expect(await compressImage(source, encoder)).toStrictEqual(failure('unreadable'));
    expect(calls.encode).toStrictEqual([]);
  });

  test('an encode that fails is an encoder failure and the pixels are freed', async () => {
    const { source, encoder, calls } = setup(pngHeader(10, 10), { encodeError: true });
    expect(await compressImage(source, encoder)).toStrictEqual(failure('encoder_failed'));
    expect(calls.closed).toBe(1);
  });

  test('an encoder that writes neither WebP nor JPEG is an encoder failure', async () => {
    const { source, encoder, calls } = setup(pngHeader(10, 10), { reports: () => 'image/png' });
    expect(await compressImage(source, encoder)).toStrictEqual(failure('encoder_failed'));
    expect(calls.encode).toStrictEqual([
      { type: 'image/webp', quality: 0.85 },
      { type: 'image/jpeg', quality: 0.85 },
    ]);
    expect(calls.closed).toBe(1);
  });
});

describe('compressImage output', () => {
  test('a photo of 6000×4000 comes out at 2560×1707, decoded once at that size', async () => {
    const { source, encoder, calls } = setup(jpegHeader(6000, 4000), { size: () => 300_000 });
    const result = await compressImage(source, encoder);
    expect(result.ok && [result.value.width, result.value.height, result.value.type]).toStrictEqual(
      [2560, 1707, 'image/webp'],
    );
    expect(calls.decode).toStrictEqual([{ width: 2560, height: 1707 }]);
    expect(calls.closed).toBe(1);
  });

  test('the size it reports is the one the decoder gave, not the one asked for', async () => {
    const { source, encoder } = setup(jpegHeader(6000, 4000), {
      actual: { width: 1707, height: 2560 },
    });
    const result = await compressImage(source, encoder);
    expect(result.ok && [result.value.width, result.value.height]).toStrictEqual([1707, 2560]);
  });

  test('a small picture is not enlarged', async () => {
    const { source, encoder, calls } = setup(pngHeader(300, 200));
    await compressImage(source, encoder);
    expect(calls.decode).toStrictEqual([{ width: 300, height: 200 }]);
  });

  test('the longest side and the target can be chosen', async () => {
    const { source, encoder, calls } = setup(pngHeader(2000, 1000), { size: () => 90 });
    const result = await compressImage(source, encoder, { maxSide: 1000, targetBytes: 100 });
    expect(result.ok && result.value.bytes.length).toBe(90);
    expect(calls.decode).toStrictEqual([{ width: 1000, height: 500 }]);
    const tight = setup(pngHeader(2000, 1000), { size: () => 90 });
    expect(await compressImage(tight.source, tight.encoder, { targetBytes: 89 })).toStrictEqual(
      failure('too_big'),
    );
  });

  test('if the first try fits there is no search', async () => {
    const { source, encoder, calls } = setup(pngHeader(100, 100), { size: () => 500_000 });
    const result = await compressImage(source, encoder);
    expect(result.ok && result.value.bytes.length).toBe(500_000);
    expect(calls.encode).toStrictEqual([{ type: 'image/webp', quality: 0.85 }]);
  });

  test('the quality is searched between 0.85 and 0.5 and the best that fits is kept', async () => {
    const { source, encoder, calls } = setup(pngHeader(100, 100), {
      size: (_type, quality) => Math.round(quality * 700_000),
    });
    const result = await compressImage(source, encoder);
    expect(calls.encode.map((call) => call.quality)).toStrictEqual([
      0.85, 0.5, 0.675, 0.763, 0.719, 0.697,
    ]);
    expect(calls.encode.every((call) => call.type === 'image/webp')).toBe(true);
    expect(result.ok && result.value.bytes.length).toBe(487_900);
  });

  test('a quality in the search that lands exactly on the target is kept', async () => {
    const { source, encoder, calls } = setup(pngHeader(100, 100), {
      size: (_type, quality) => (quality === 0.675 ? 500_000 : quality > 0.675 ? 600_000 : 400_000),
    });
    const result = await compressImage(source, encoder);
    expect(calls.encode.map((call) => call.quality)).toStrictEqual([
      0.85, 0.5, 0.675, 0.763, 0.719, 0.697,
    ]);
    expect(result.ok && result.value.bytes.length).toBe(500_000);
  });

  test('a lowest quality that just fits is used, and one byte over is not', async () => {
    const lowest = (extra: number) =>
      setup(pngHeader(100, 100), {
        size: (_type, quality) => (quality === 0.5 ? 500_000 + extra : 500_001 + extra),
      });
    const fits = lowest(0);
    const result = await compressImage(fits.source, fits.encoder);
    expect(result.ok && result.value.bytes.length).toBe(500_000);
    expect(fits.calls.encode.map((call) => call.quality)).toStrictEqual([
      0.85, 0.5, 0.675, 0.588, 0.544, 0.522,
    ]);
    const over = lowest(1);
    const refused = await compressImage(over.source, over.encoder);
    expect(refused).toStrictEqual(failure('too_big'));
  });

  test('when the lowest quality is too heavy the picture is shrunk and tried again', async () => {
    const { source, encoder, calls } = setup(jpegHeader(6000, 4000), {
      size: (_type, _quality, decode) => (decode === 1 ? 900_000 : 400_000),
    });
    const result = await compressImage(source, encoder);
    expect(calls.decode).toStrictEqual([
      { width: 2560, height: 1707 },
      { width: 1920, height: 1280 },
    ]);
    expect(result.ok && [result.value.width, result.value.height]).toStrictEqual([1920, 1280]);
    expect(calls.closed).toBe(2);
  });

  test('it shrinks at most twice and then gives up', async () => {
    const { source, encoder, calls } = setup(jpegHeader(6000, 4000), { size: () => 900_000 });
    expect(await compressImage(source, encoder)).toStrictEqual(failure('too_big'));
    expect(calls.decode).toStrictEqual([
      { width: 2560, height: 1707 },
      { width: 1920, height: 1280 },
      { width: 1280, height: 854 },
    ]);
    expect(calls.closed).toBe(3);
  });

  test('a shrunk side is never less than one pixel', async () => {
    const { source, encoder, calls } = setup(jpegHeader(2000, 1), { size: () => 900_000 });
    await compressImage(source, encoder);
    expect(calls.decode.map((call) => call.height)).toStrictEqual([1, 1, 1]);
  });

  test('a browser that cannot write WebP gets JPEG, searched the same way', async () => {
    const { source, encoder, calls } = setup(pngHeader(100, 100), {
      reports: (type) => (type === 'image/webp' ? 'image/png' : type),
      size: (type, quality) => (type === 'image/jpeg' ? Math.round(quality * 700_000) : 9_999_999),
    });
    const result = await compressImage(source, encoder);
    expect(calls.encode.map((call) => call.type)).toStrictEqual([
      'image/webp',
      'image/jpeg',
      'image/jpeg',
      'image/jpeg',
      'image/jpeg',
      'image/jpeg',
      'image/jpeg',
    ]);
    expect(result.ok && [result.value.type, result.value.bytes.length]).toStrictEqual([
      'image/jpeg',
      487_900,
    ]);
  });

  test('a JPEG that fits at once is returned as JPEG', async () => {
    const { source, encoder } = setup(pngHeader(100, 100), {
      reports: (type) => (type === 'image/webp' ? 'image/png' : type),
    });
    const result = await compressImage(source, encoder);
    expect(result.ok && result.value.type).toBe('image/jpeg');
  });

  test('the file is not read whole by the plan: that is the decoder’s business', async () => {
    const { source, encoder, calls } = setup(pngHeader(100, 100));
    await compressImage(source, encoder);
    expect(calls.allCalled).toBe(0);
  });
});
