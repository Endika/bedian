import type { CompressOptions } from './compressImage';

export const PORTRAIT_SIDE = 256;
export const MAX_ZOOM = 8;

/** What the compression step needs for a portrait: a 256 px square under the 60 000 bytes the database allows. */
export const PORTRAIT_OPTIONS: CompressOptions = {
  maxSide: PORTRAIT_SIDE,
  targetBytes: 60_000,
};

export type PortraitView = {
  width: number;
  height: number;
  /** Where the centre of the portrait falls on the picture, in its own pixels. */
  centerX: number;
  centerY: number;
  /** 1 shows the largest square the picture holds; 2 shows half of its side. */
  zoom: number;
};

/** A square of the source, drawn onto a `size` × `size` canvas and shown through a circle. */
export type PortraitCrop = {
  sourceX: number;
  sourceY: number;
  sourceSide: number;
  size: number;
};

const isPositive = (value: number) => Number.isFinite(value) && value > 0;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** The square to cut, always inside the picture; null if the picture or the view make no sense. */
export function cropPortrait(view: PortraitView): PortraitCrop | null {
  const { width, height, centerX, centerY, zoom } = view;
  if (!isPositive(width) || !isPositive(height) || !isPositive(zoom)) return null;
  if (!Number.isFinite(centerX) || !Number.isFinite(centerY)) return null;

  const sourceSide = Math.max(1, Math.floor(Math.min(width, height) / clamp(zoom, 1, MAX_ZOOM)));
  const half = sourceSide / 2;
  return {
    sourceX: clamp(Math.round(centerX - half), 0, width - sourceSide),
    sourceY: clamp(Math.round(centerY - half), 0, height - sourceSide),
    sourceSide,
    size: PORTRAIT_SIDE,
  };
}
