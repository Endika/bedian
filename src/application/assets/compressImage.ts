import { readImageSize, sniffImageType } from '../../domain/assets/imageHeader';
import type {
  DecodedImage,
  EncodedImage,
  ImageEncoder,
  ImageSource,
  OutputType,
} from './ImageEncoder';

export const MAX_INPUT_BYTES = 25 * 1024 * 1024;
export const MAX_INPUT_PIXELS = 40_000_000;

/** Enough for the header of any JPEG that has a sane amount of metadata before its frame. */
const HEADER_BYTES = 256 * 1024;
const QUALITY_MAX = 0.85;
const QUALITY_MIN = 0.5;
const SEARCH_STEPS = 4;
/** If even the lowest quality is too heavy, the picture is shrunk by these factors in turn. */
const SHRINK_FACTORS = [1, 0.75, 0.5];

export type CompressOptions = { maxSide?: number; targetBytes?: number };

export type CompressError =
  | 'too_heavy'
  | 'unsupported_type'
  | 'unreadable'
  | 'too_many_pixels'
  | 'too_big'
  | 'encoder_failed';

export type Compressed = {
  bytes: Uint8Array;
  type: OutputType;
  width: number;
  height: number;
};

export type CompressResult = { ok: true; value: Compressed } | { ok: false; error: CompressError };

const fail = (error: CompressError) => ({ ok: false, error }) as const;

const roundTo = (value: number, decimals: number): number => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

const scaled = (side: number, factor: number): number => Math.max(1, Math.round(side * factor));

/** `size` shrunk to fit `maxSide` on its longest side, never enlarged, keeping its proportions. */
export function fitWithin(size: { width: number; height: number }, maxSide: number) {
  const factor = Math.min(1, maxSide / Math.max(size.width, size.height));
  return { width: scaled(size.width, factor), height: scaled(size.height, factor) };
}

type Search = { type: OutputType; encoded: EncodedImage } | null;

/** The best quality in the range that fits, found by bisection; null if even the lowest is too heavy. */
async function searchQuality(image: DecodedImage, targetBytes: number): Promise<Search> {
  let type: OutputType = 'image/webp';
  let best = await image.encode(type, QUALITY_MAX);
  if (best.type !== type) {
    type = 'image/jpeg';
    best = await image.encode(type, QUALITY_MAX);
    // Caught below as a failed encoder, like an encoder that throws.
    if (best.type !== type) throw new Error('no encoder for WebP or JPEG');
  }
  if (best.bytes.length <= targetBytes) return { type, encoded: best };

  let low = QUALITY_MIN;
  let high = QUALITY_MAX;
  const floor = await image.encode(type, low);
  if (floor.bytes.length > targetBytes) return null;
  best = floor;
  for (let step = 0; step < SEARCH_STEPS; step += 1) {
    const quality = roundTo((low + high) / 2, 3);
    const candidate = await image.encode(type, quality);
    if (candidate.bytes.length <= targetBytes) {
      best = candidate;
      low = quality;
    } else {
      high = quality;
    }
  }
  return { type, encoded: best };
}

export type Inspected =
  | { ok: true; size: { width: number; height: number } }
  | { ok: false; error: CompressError };

/**
 * What a picked file is before anything decodes it: refused when it is too heavy, no JPEG, PNG or WebP by its
 * first bytes, unreadable or with too many pixels; otherwise the size its header declares.
 */
export async function inspectImage(source: ImageSource): Promise<Inspected> {
  if (source.size > MAX_INPUT_BYTES) return fail('too_heavy');
  const head = await source.head(HEADER_BYTES);
  const type = sniffImageType(head);
  if (!type) return fail('unsupported_type');
  const size = readImageSize(head, type);
  if (!size) return fail('unreadable');
  if (size.width * size.height > MAX_INPUT_PIXELS) return fail('too_many_pixels');
  return { ok: true, size };
}

/**
 * Turns a picked file into the picture that is uploaded: the types are checked by their first bytes,
 * a file that is too heavy or declares too many pixels is refused before anything is decoded, and
 * the result is a new WebP (JPEG if the browser cannot write WebP) with no metadata of the original.
 */
export async function compressImage(
  source: ImageSource,
  encoder: ImageEncoder,
  options: CompressOptions = {},
): Promise<CompressResult> {
  const { maxSide = 2560, targetBytes = 500_000 } = options;
  const inspected = await inspectImage(source);
  if (!inspected.ok) return inspected;
  const { size } = inspected;

  const fitted = fitWithin(size, maxSide);
  for (const factor of SHRINK_FACTORS) {
    let image: DecodedImage;
    try {
      image = await encoder.decode(
        source,
        scaled(fitted.width, factor),
        scaled(fitted.height, factor),
      );
    } catch {
      return fail('unreadable');
    }
    try {
      const found = await searchQuality(image, targetBytes);
      if (found) {
        const { type: outputType, encoded } = found;
        return {
          ok: true,
          value: {
            bytes: encoded.bytes,
            type: outputType,
            width: image.width,
            height: image.height,
          },
        };
      }
    } catch {
      return fail('encoder_failed');
    } finally {
      image.close();
    }
  }
  return fail('too_big');
}
