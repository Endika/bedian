import type { ImagePoint, ImageSize } from './calibration';
import { KEEP_IN_VIEW } from './viewport';

/** Screen pixels per picture pixel; x, y in screen pixels. */
export type ImageView = { scale: number; x: number; y: number };

export type ScaleLimits = { min: number; max: number };

export const IMAGE_PADDING = 16;
/** Screen pixels per picture pixel: enough to place a line to the pixel. */
export const MAX_IMAGE_SCALE = 8;
const MIN_SHARE_OF_FIT = 0.5;

const middle = (a: ImagePoint, b: ImagePoint): ImagePoint => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

const fitScale = (image: ImageSize, box: ImageSize): number =>
  Math.min(
    (box.width - 2 * IMAGE_PADDING) / image.width,
    (box.height - 2 * IMAGE_PADDING) / image.height,
  );

export const scaleLimits = (image: ImageSize, box: ImageSize): ScaleLimits => ({
  min: Math.min(fitScale(image, box) * MIN_SHARE_OF_FIT, MAX_IMAGE_SCALE),
  max: MAX_IMAGE_SCALE,
});

export function fitImage(image: ImageSize, box: ImageSize): ImageView {
  const scale = Math.min(fitScale(image, box), MAX_IMAGE_SCALE);
  return {
    scale,
    x: (box.width - image.width * scale) / 2,
    y: (box.height - image.height * scale) / 2,
  };
}

export const toImagePoint = (view: ImageView, screen: ImagePoint): ImagePoint => ({
  x: (screen.x - view.x) / view.scale,
  y: (screen.y - view.y) / view.scale,
});

export const toScreenPoint = (view: ImageView, point: ImagePoint): ImagePoint => ({
  x: point.x * view.scale + view.x,
  y: point.y * view.scale + view.y,
});

export function zoomImage(
  view: ImageView,
  factor: number,
  anchor: ImagePoint,
  limits: ScaleLimits,
): ImageView {
  const scale = Math.min(Math.max(view.scale * factor, limits.min), limits.max);
  const ratio = scale / view.scale;
  return {
    scale,
    x: anchor.x - (anchor.x - view.x) * ratio,
    y: anchor.y - (anchor.y - view.y) * ratio,
  };
}

/** At least `KEEP_IN_VIEW` pixels of the picture (or all of it) stay in the box. */
export function panImage(
  view: ImageView,
  dx: number,
  dy: number,
  image: ImageSize,
  box: ImageSize,
): ImageView {
  const reach = (offset: number, side: number, room: number) => {
    const span = side * view.scale;
    const keep = Math.min(KEEP_IN_VIEW, span);
    return Math.min(Math.max(offset, keep - span), room - keep);
  };
  return {
    scale: view.scale,
    x: reach(view.x + dx, image.width, box.width),
    y: reach(view.y + dy, image.height, box.height),
  };
}

export function pinchImage(
  start: ImageView,
  from: readonly [ImagePoint, ImagePoint],
  to: readonly [ImagePoint, ImagePoint],
  limits: ScaleLimits,
): ImageView {
  const before = Math.hypot(from[1].x - from[0].x, from[1].y - from[0].y);
  const after = Math.hypot(to[1].x - to[0].x, to[1].y - to[0].y);
  const anchor = middle(from[0], from[1]);
  const now = middle(to[0], to[1]);
  const zoomed = zoomImage(start, before === 0 ? 1 : after / before, anchor, limits);
  return { scale: zoomed.scale, x: zoomed.x + now.x - anchor.x, y: zoomed.y + now.y - anchor.y };
}
