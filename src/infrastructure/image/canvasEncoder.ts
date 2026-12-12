import { fitWithin } from '../../application/assets/compressImage';
import type {
  DecodedImage,
  ImageEncoder,
  ImageSource,
} from '../../application/assets/ImageEncoder';

/** A picture the browser has decoded, with the call that frees it. */
export type Bitmap = { source: CanvasImageSource; width: number; height: number; close(): void };

/** Which side to shrink to the size asked for; the browser keeps the proportions of the other. */
export type ResizeHint = { resizeWidth: number } | { resizeHeight: number };

/** A canvas the picture is drawn on to be encoded. */
export type EncodeSurface = {
  draw(image: CanvasImageSource, width: number, height: number): void;
  toBlob(type: string, quality: number): Promise<Blob | null>;
  /** Frees the pixels. */
  release(): void;
};

/** What the encoder needs from the browser, so that the rest can be tested without one. */
export type EncoderEnv = {
  decode(blob: Blob, hint: ResizeHint): Promise<Bitmap>;
  surface(width: number, height: number): EncodeSurface | null;
};

/**
 * Decodes with the browser, shrinking while it decodes, and encodes through a canvas. The picture
 * comes out upright (the EXIF orientation is applied by the decoder) and without any metadata, since
 * a canvas carries only pixels. The decoder is asked to reach the longer side of the target, and the
 * canvas does the last fit: the header says nothing about orientation, so the browser may have
 * turned the picture and its proportions may not be the ones asked.
 */
export function createCanvasEncoder(env: EncoderEnv): ImageEncoder {
  return {
    async decode(source: ImageSource, width: number, height: number): Promise<DecodedImage> {
      const blob = new Blob([(await source.all()) as BlobPart]);
      const bitmap = await env.decode(
        blob,
        width >= height ? { resizeWidth: width } : { resizeHeight: height },
      );
      try {
        const target = fitWithin(bitmap, Math.max(width, height));
        const surface = env.surface(target.width, target.height);
        if (!surface) throw new Error('no canvas to draw on');
        surface.draw(bitmap.source, target.width, target.height);
        return {
          width: target.width,
          height: target.height,
          async encode(type, quality) {
            const encoded = await surface.toBlob(type, quality);
            if (!encoded) throw new Error('the canvas could not encode the picture');
            return { bytes: new Uint8Array(await encoded.arrayBuffer()), type: encoded.type };
          },
          close: () => surface.release(),
        };
      } finally {
        bitmap.close();
      }
    },
  };
}

type BitmapOptions = ResizeHint & {
  imageOrientation?: 'from-image';
  resizeQuality?: 'high';
};

/** The parts of the browser the encoder uses. Missing ones are what older browsers lack. */
export type BrowserScope = {
  createImageBitmap?: (blob: Blob, options?: BitmapOptions) => Promise<ImageBitmap>;
  OffscreenCanvas?: new (
    width: number,
    height: number,
  ) => {
    getContext(kind: '2d'): {
      drawImage(image: CanvasImageSource, x: number, y: number, w: number, h: number): void;
    } | null;
    convertToBlob(options: { type: string; quality: number }): Promise<Blob>;
    width: number;
  };
  document: Pick<Document, 'createElement'>;
  URL: Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'>;
};

const fromBitmap = (bitmap: ImageBitmap): Bitmap => ({
  source: bitmap,
  width: bitmap.width,
  height: bitmap.height,
  close: () => bitmap.close(),
});

/** The last resort: an `<img>`, which every browser decodes upright and which cannot shrink while decoding. */
async function fromElement(scope: BrowserScope, blob: Blob): Promise<Bitmap> {
  const url = scope.URL.createObjectURL(blob);
  const image = scope.document.createElement('img');
  image.src = url;
  try {
    await image.decode();
  } catch (error) {
    scope.URL.revokeObjectURL(url);
    throw error;
  }
  return {
    source: image,
    width: image.naturalWidth,
    height: image.naturalHeight,
    close: () => scope.URL.revokeObjectURL(url),
  };
}

async function decodeInBrowser(scope: BrowserScope, blob: Blob, hint: ResizeHint): Promise<Bitmap> {
  const make = scope.createImageBitmap;
  // Stryker disable next-line ConditionalExpression: equivalent, without createImageBitmap both calls below throw and end on the element too
  if (!make) return fromElement(scope, blob);
  try {
    return fromBitmap(
      await make(blob, { ...hint, imageOrientation: 'from-image', resizeQuality: 'high' }),
    );
  } catch {
    // Some browsers refuse the options (Safari knows no 'from-image' before 17); the plain call turns the picture upright by itself.
  }
  try {
    return fromBitmap(await make(blob));
  } catch {
    return fromElement(scope, blob);
  }
}

function surfaceIn(scope: BrowserScope, width: number, height: number): EncodeSurface | null {
  if (scope.OffscreenCanvas) {
    const canvas = new scope.OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    return {
      draw: (image, w, h) => ctx.drawImage(image, 0, 0, w, h),
      toBlob: (type, quality) => canvas.convertToBlob({ type, quality }),
      release: () => {
        canvas.width = 0;
      },
    };
  }
  const canvas = scope.document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return {
    draw: (image, w, h) => ctx.drawImage(image, 0, 0, w, h),
    toBlob: (type, quality) =>
      new Promise((resolve) => {
        canvas.toBlob(resolve, type, quality);
      }),
    release: () => {
      canvas.width = 0;
    },
  };
}

export const browserEnv = (scope: BrowserScope): EncoderEnv => ({
  decode: (blob, hint) => decodeInBrowser(scope, blob, hint),
  surface: (width, height) => surfaceIn(scope, width, height),
});

/** The encoder of the page this runs in. */
export const browserEncoder = (): ImageEncoder =>
  createCanvasEncoder(browserEnv(globalThis as unknown as BrowserScope));
