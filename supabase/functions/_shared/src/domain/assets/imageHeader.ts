// Generated from src/domain/assets/imageHeader.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';

export type ImageSize = { width: number; height: number };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];

const ascii = (text: string): number[] => [...text].map((char) => char.charCodeAt(0));

/** A byte past the end reads as undefined, which matches nothing. */
const hasBytesAt = (bytes: Uint8Array, offset: number, expected: readonly number[]): boolean =>
  expected.every((b, i) => bytes[offset + i] === b);

const viewOf = (bytes: Uint8Array): DataView =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** The type the first bytes say the file is, whatever its name or its declared type say. */
export function sniffImageType(bytes: Uint8Array): ImageType | null {
  if (hasBytesAt(bytes, 0, PNG_SIGNATURE)) return 'image/png';
  if (hasBytesAt(bytes, 0, JPEG_SIGNATURE)) return 'image/jpeg';
  if (hasBytesAt(bytes, 0, ascii('RIFF')) && hasBytesAt(bytes, 8, ascii('WEBP'))) {
    return 'image/webp';
  }
  return null;
}

const positive = (width: number, height: number): ImageSize | null =>
  width > 0 && height > 0 ? { width, height } : null;

function pngSize(bytes: Uint8Array): ImageSize | null {
  if (bytes.length < 24 || !hasBytesAt(bytes, 12, ascii('IHDR'))) return null;
  const view = viewOf(bytes);
  return positive(view.getUint32(16), view.getUint32(20));
}

const isStartOfFrame = (marker: number): boolean =>
  marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;

function jpegSize(bytes: Uint8Array): ImageSize | null {
  const view = viewOf(bytes);
  let at = 2;
  // A frame header is nine bytes long, so nothing shorter than that can still hold the size.
  while (at + 9 <= bytes.length) {
    if (view.getUint8(at) !== 0xff) return null;
    const marker = view.getUint8(at + 1);
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) return null;
    // A length under two lands the next read on its own zero byte, which is not a marker.
    const length = view.getUint16(at + 2);
    if (isStartOfFrame(marker)) {
      return positive(view.getUint16(at + 7), view.getUint16(at + 5));
    }
    at += 2 + length;
  }
  return null;
}

function webpSize(bytes: Uint8Array): ImageSize | null {
  const view = viewOf(bytes);
  if (hasBytesAt(bytes, 12, ascii('VP8 '))) {
    if (bytes.length < 30 || !hasBytesAt(bytes, 23, [0x9d, 0x01, 0x2a])) return null;
    return positive(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
  }
  if (hasBytesAt(bytes, 12, ascii('VP8L'))) {
    if (bytes.length < 25 || bytes[20] !== 0x2f) return null;
    const bits = view.getUint32(21, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (hasBytesAt(bytes, 12, ascii('VP8X'))) {
    if (bytes.length < 30) return null;
    const read24 = (at: number) => view.getUint16(at, true) | (view.getUint8(at + 2) << 16);
    return { width: read24(24) + 1, height: read24(27) + 1 };
  }
  return null;
}

/**
 * The pixel size a file declares in its header, read without decoding it, or null if the header
 * is cut or odd. Only what is needed before a decode can blow up the memory.
 */
export function readImageSize(bytes: Uint8Array, type: ImageType): ImageSize | null {
  if (type === 'image/png') return pngSize(bytes);
  if (type === 'image/jpeg') return jpegSize(bytes);
  return webpSize(bytes);
}
