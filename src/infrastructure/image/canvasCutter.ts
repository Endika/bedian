import type { PortraitCutter } from '../../application/assets/portraitEditor';

export type CutSurface = {
  draw(
    image: CanvasImageSource,
    from: { x: number; y: number; side: number },
    size: number,
  ): boolean;
  toBlob(type: string): Promise<Blob | null>;
};

export type CutEnv = { surface(size: number): CutSurface };

/** Lossless PNG: compression comes after. */
export const createCutter =
  (env: CutEnv): PortraitCutter =>
  async (image, crop) => {
    const surface = env.surface(crop.size);
    const drawn = surface.draw(
      image,
      { x: crop.sourceX, y: crop.sourceY, side: crop.sourceSide },
      crop.size,
    );
    return drawn ? surface.toBlob('image/png') : null;
  };

export const browserCutter = (): PortraitCutter =>
  createCutter({
    surface(size) {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      return {
        draw(image, from, side) {
          if (!ctx) return false;
          ctx.drawImage(image, from.x, from.y, from.side, from.side, 0, 0, side, side);
          return true;
        },
        toBlob: (type) => new Promise((resolve) => canvas.toBlob(resolve, type)),
      };
    },
  });
