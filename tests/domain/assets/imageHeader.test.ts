import { describe, expect, test } from 'vitest';
import { readImageSize, sniffImageType } from '../../../src/domain/assets/imageHeader';

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));
const be16 = (n: number) => [n >> 8, n & 0xff];
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const le16 = (n: number) => [n & 0xff, n >> 8];
const le24 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff];
const le32 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
const bytes = (...parts: number[][]) => new Uint8Array(parts.flat());
const zeros = (n: number) => new Array<number>(n).fill(0);

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const png = (width: number, height: number) =>
  bytes(PNG_SIGNATURE, be32(13), ascii('IHDR'), be32(width), be32(height), [8, 6, 0, 0, 0]);

const riff = (chunk: number[]) =>
  bytes(ascii('RIFF'), le32(chunk.length + 4), ascii('WEBP'), chunk);

const vp8 = (width: number, height: number) =>
  riff([
    ...ascii('VP8 '),
    ...le32(10),
    ...[0x30, 0x01, 0x00],
    ...[0x9d, 0x01, 0x2a],
    ...le16(width),
    ...le16(height),
  ]);

const vp8l = (width: number, height: number) =>
  riff([...ascii('VP8L'), ...le32(5), 0x2f, ...le32(((width - 1) | ((height - 1) << 14)) >>> 0)]);

const vp8x = (width: number, height: number) =>
  riff([...ascii('VP8X'), ...le32(10), ...[0, 0, 0, 0], ...le24(width - 1), ...le24(height - 1)]);

const segment = (marker: number, body: number[]) => [
  0xff,
  marker,
  ...be16(body.length + 2),
  ...body,
];
const frame = (marker: number, width: number, height: number) =>
  segment(marker, [8, ...be16(height), ...be16(width), 3, 1, 0x22, 0]);
const jpeg = (...segments: number[][]) => bytes([0xff, 0xd8], ...segments);

describe('sniffImageType', () => {
  test('knows PNG, JPEG and WebP by their first bytes', () => {
    expect(sniffImageType(png(1, 1))).toBe('image/png');
    expect(sniffImageType(jpeg(frame(0xc0, 1, 1)))).toBe('image/jpeg');
    expect(sniffImageType(vp8(1, 1))).toBe('image/webp');
  });

  test('wants the whole signature of each type', () => {
    expect(sniffImageType(bytes(PNG_SIGNATURE.slice(0, 7)))).toBeNull();
    expect(sniffImageType(bytes([...PNG_SIGNATURE.slice(0, 7), 0x0b]))).toBeNull();
    expect(sniffImageType(bytes([0xff, 0xd8]))).toBeNull();
    expect(sniffImageType(bytes([0xff, 0xd8, 0xfe]))).toBeNull();
    expect(sniffImageType(bytes([0xfe, 0xd8, 0xff]))).toBeNull();
    expect(sniffImageType(bytes(ascii('RIFF'), le32(4), ascii('WEBO')))).toBeNull();
    expect(sniffImageType(bytes(ascii('RIFF'), le32(4), ascii('WEB')))).toBeNull();
    expect(sniffImageType(bytes(ascii('RIFX'), le32(4), ascii('WEBP')))).toBeNull();
    expect(sniffImageType(bytes(ascii('RIFF'), le32(4), ascii('XEBP')))).toBeNull();
    expect(sniffImageType(bytes(ascii('RIFF'), le32(4), ascii('WAVE')))).toBeNull();
  });

  test('knows a file that is nothing but its signature', () => {
    expect(sniffImageType(bytes(PNG_SIGNATURE))).toBe('image/png');
    expect(sniffImageType(bytes([0xff, 0xd8, 0xff]))).toBe('image/jpeg');
    expect(sniffImageType(bytes(ascii('RIFF'), le32(4), ascii('WEBP')))).toBe('image/webp');
  });

  test('does not know SVG, GIF, HEIC, text or an empty file', () => {
    expect(sniffImageType(bytes(ascii('<svg xmlns="http://www.w3.org/2000/svg"/>')))).toBeNull();
    expect(sniffImageType(bytes(ascii('GIF89a'), zeros(10)))).toBeNull();
    expect(sniffImageType(bytes(zeros(4), ascii('ftypheic'), zeros(4)))).toBeNull();
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });

  test('works on a view that does not start at the beginning of its buffer', () => {
    const whole = bytes([1, 2, 3], [...vp8(5, 6)]);
    expect(sniffImageType(whole.subarray(3))).toBe('image/webp');
    expect(readImageSize(whole.subarray(3), 'image/webp')).toStrictEqual({ width: 5, height: 6 });
  });
});

describe('readImageSize of a PNG', () => {
  test('reads width and height from the IHDR chunk', () => {
    expect(readImageSize(png(6000, 4000), 'image/png')).toStrictEqual({
      width: 6000,
      height: 4000,
    });
    expect(readImageSize(png(300, 7), 'image/png')).toStrictEqual({ width: 300, height: 7 });
  });

  test('reads a header of 100 megapixels without any pixel data', () => {
    const header = png(10_000, 10_000);
    expect(header.length).toBe(29);
    expect(readImageSize(header, 'image/png')).toStrictEqual({ width: 10_000, height: 10_000 });
  });

  test('reads sizes above 16 bits and up to 32', () => {
    expect(readImageSize(png(70_000, 3), 'image/png')).toStrictEqual({ width: 70_000, height: 3 });
    expect(readImageSize(png(3, 4_000_000_000), 'image/png')).toStrictEqual({
      width: 3,
      height: 4_000_000_000,
    });
  });

  test('is null when the header is cut before the height ends, or has no IHDR', () => {
    expect(readImageSize(png(5, 5).subarray(0, 24), 'image/png')).toStrictEqual({
      width: 5,
      height: 5,
    });
    expect(readImageSize(png(5, 5).subarray(0, 23), 'image/png')).toBeNull();
    const notHeader = png(5, 5);
    notHeader.set(ascii('IHDX'), 12);
    expect(readImageSize(notHeader, 'image/png')).toBeNull();
    const late = png(5, 5);
    late.set(ascii('JHDR'), 12);
    expect(readImageSize(late, 'image/png')).toBeNull();
  });

  test('is null for a side of zero', () => {
    expect(readImageSize(png(0, 5), 'image/png')).toBeNull();
    expect(readImageSize(png(5, 0), 'image/png')).toBeNull();
  });
});

describe('readImageSize of a JPEG', () => {
  test('reads the first frame header, whichever of the frame markers it is', () => {
    for (const marker of [
      0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
    ]) {
      expect(readImageSize(jpeg(frame(marker, 6000, 4000)), 'image/jpeg')).toStrictEqual({
        width: 6000,
        height: 4000,
      });
    }
  });

  test('reads width and height in the right order', () => {
    expect(readImageSize(jpeg(frame(0xc0, 640, 480)), 'image/jpeg')).toStrictEqual({
      width: 640,
      height: 480,
    });
    expect(readImageSize(jpeg(frame(0xc0, 1, 65_535)), 'image/jpeg')).toStrictEqual({
      width: 1,
      height: 65_535,
    });
  });

  test('skips the segments before the frame: metadata, tables and the thumbnail', () => {
    const exif = segment(0xe1, [...ascii('Exif'), 0, 0, ...zeros(300)]);
    const tables = segment(0xdb, zeros(65));
    const huffman = segment(0xc4, zeros(20));
    const arithmetic = segment(0xcc, zeros(2));
    const lossless = segment(0xc8, zeros(2));
    const before = segment(0xbf, zeros(2));
    const after = segment(0xd0, zeros(2));
    expect(
      readImageSize(
        jpeg(exif, tables, huffman, arithmetic, lossless, before, after, frame(0xc2, 90, 80)),
        'image/jpeg',
      ),
    ).toStrictEqual({ width: 90, height: 80 });
  });

  test('is null when a segment does not start with a marker', () => {
    expect(
      readImageSize(bytes([0xff, 0xd8, 0x00], frame(0xc0, 12, 34).slice(1)), 'image/jpeg'),
    ).toBeNull();
  });

  test('is null at the end of the picture even if a frame follows', () => {
    const data = jpeg([0xff, 0xd9, 0x00, 0x04, 0x00, 0x00], frame(0xc0, 12, 34));
    expect(readImageSize(data, 'image/jpeg')).toBeNull();
  });

  test('is null when a segment declares a length too short to hold itself', () => {
    expect(
      readImageSize(jpeg([0xff, 0xe0, 0x00, 0x00], frame(0xc0, 12, 34)), 'image/jpeg'),
    ).toBeNull();
    expect(
      readImageSize(jpeg([0xff, 0xe0, 0x00, 0x01, 0x00], frame(0xc0, 12, 34)), 'image/jpeg'),
    ).toBeNull();
  });

  test('skips fill bytes between segments', () => {
    const data = jpeg([0xff, 0xff, 0xff], segment(0xe0, zeros(5)), [0xff], frame(0xc0, 12, 34));
    expect(readImageSize(data, 'image/jpeg')).toStrictEqual({ width: 12, height: 34 });
  });

  test('is null when the scan or the end comes before any frame', () => {
    expect(
      readImageSize(jpeg(segment(0xda, zeros(10)), frame(0xc0, 1, 1)), 'image/jpeg'),
    ).toBeNull();
    expect(readImageSize(jpeg([0xff, 0xd9, 0, 5], frame(0xc0, 1, 1)), 'image/jpeg')).toBeNull();
  });

  test('is null when it is not a marker where one must be, or a segment says it is shorter than itself', () => {
    expect(readImageSize(jpeg([0x00, 0xc0, 0, 17], zeros(20)), 'image/jpeg')).toBeNull();
    expect(readImageSize(jpeg([0xff, 0xe0, 0, 1], frame(0xc0, 9, 9)), 'image/jpeg')).toBeNull();
    expect(readImageSize(jpeg([0xff, 0xe0, 0, 2], frame(0xc0, 9, 9)), 'image/jpeg')).toStrictEqual({
      width: 9,
      height: 9,
    });
  });

  test('is null when the header is cut', () => {
    const whole = jpeg(frame(0xc0, 20, 30));
    expect(readImageSize(whole.subarray(0, whole.length), 'image/jpeg')).toStrictEqual({
      width: 20,
      height: 30,
    });
    expect(readImageSize(whole.subarray(0, 11), 'image/jpeg')).toStrictEqual({
      width: 20,
      height: 30,
    });
    expect(readImageSize(whole.subarray(0, 10), 'image/jpeg')).toBeNull();
    expect(readImageSize(whole.subarray(0, 5), 'image/jpeg')).toBeNull();
    expect(readImageSize(bytes([0xff, 0xd8, 0xff]), 'image/jpeg')).toBeNull();
    expect(readImageSize(bytes([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg')).toBeNull();
  });

  test('stops looking at the end of what it was given when a segment jumps past it', () => {
    expect(
      readImageSize(jpeg(segment(0xe1, zeros(500))).subarray(0, 100), 'image/jpeg'),
    ).toBeNull();
  });

  test('is null for a side of zero', () => {
    expect(readImageSize(jpeg(frame(0xc0, 0, 5)), 'image/jpeg')).toBeNull();
    expect(readImageSize(jpeg(frame(0xc0, 5, 0)), 'image/jpeg')).toBeNull();
  });
});

describe('readImageSize of a WebP', () => {
  test('reads the lossy format (VP8), masking the two scale bits', () => {
    expect(readImageSize(vp8(2560, 1707), 'image/webp')).toStrictEqual({
      width: 2560,
      height: 1707,
    });
    expect(readImageSize(vp8(0x4000 | 321, 0x8000 | 123), 'image/webp')).toStrictEqual({
      width: 321,
      height: 123,
    });
  });

  test('reads the lossless format (VP8L), which stores each side minus one in 14 bits', () => {
    expect(readImageSize(vp8l(1, 1), 'image/webp')).toStrictEqual({ width: 1, height: 1 });
    expect(readImageSize(vp8l(2560, 1707), 'image/webp')).toStrictEqual({
      width: 2560,
      height: 1707,
    });
    expect(readImageSize(vp8l(16_384, 9), 'image/webp')).toStrictEqual({
      width: 16_384,
      height: 9,
    });
    expect(readImageSize(vp8l(9, 16_384), 'image/webp')).toStrictEqual({
      width: 9,
      height: 16_384,
    });
  });

  test('reads the extended format (VP8X), which stores each side minus one in 24 bits', () => {
    expect(readImageSize(vp8x(1, 1), 'image/webp')).toStrictEqual({ width: 1, height: 1 });
    expect(readImageSize(vp8x(70_000, 500), 'image/webp')).toStrictEqual({
      width: 70_000,
      height: 500,
    });
    expect(readImageSize(vp8x(500, 70_000), 'image/webp')).toStrictEqual({
      width: 500,
      height: 70_000,
    });
    expect(readImageSize(vp8x(16_777_216, 16_777_216), 'image/webp')).toStrictEqual({
      width: 16_777_216,
      height: 16_777_216,
    });
  });

  test('is null for a cut or odd header in any of the three formats', () => {
    expect(readImageSize(vp8(5, 5).subarray(0, 29), 'image/webp')).toBeNull();
    expect(readImageSize(vp8(5, 5).subarray(0, 30), 'image/webp')).toStrictEqual({
      width: 5,
      height: 5,
    });
    expect(readImageSize(vp8l(5, 5).subarray(0, 24), 'image/webp')).toBeNull();
    expect(readImageSize(vp8l(5, 5).subarray(0, 25), 'image/webp')).toStrictEqual({
      width: 5,
      height: 5,
    });
    expect(readImageSize(vp8x(5, 5).subarray(0, 29), 'image/webp')).toBeNull();
    expect(readImageSize(vp8x(5, 5).subarray(0, 30), 'image/webp')).toStrictEqual({
      width: 5,
      height: 5,
    });
    const badStart = vp8(5, 5);
    badStart[23] = 0;
    expect(readImageSize(badStart, 'image/webp')).toBeNull();
    const badStart2 = vp8(5, 5);
    badStart2[24] = 0;
    expect(readImageSize(badStart2, 'image/webp')).toBeNull();
    const badStart3 = vp8(5, 5);
    badStart3[25] = 0;
    expect(readImageSize(badStart3, 'image/webp')).toBeNull();
    const noSignature = vp8l(5, 5);
    noSignature[20] = 0;
    expect(readImageSize(noSignature, 'image/webp')).toBeNull();
    expect(readImageSize(riff([...ascii('ALPH'), ...zeros(20)]), 'image/webp')).toBeNull();
  });

  test('is null for a lossy side of zero', () => {
    expect(readImageSize(vp8(0, 5), 'image/webp')).toBeNull();
    expect(readImageSize(vp8(5, 0), 'image/webp')).toBeNull();
    expect(readImageSize(vp8(0x4000, 5), 'image/webp')).toBeNull();
  });

  test('tells the chunk by its four letters', () => {
    const lossyAsLossless = vp8(5, 5);
    lossyAsLossless.set(ascii('VP8L'), 12);
    expect(readImageSize(lossyAsLossless, 'image/webp')).toBeNull();
    const longName = vp8(5, 5);
    longName.set(ascii('VP8Y'), 12);
    expect(readImageSize(longName, 'image/webp')).toBeNull();
  });
});
