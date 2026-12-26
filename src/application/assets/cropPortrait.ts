import { clamp } from '../../domain/shared/clamp';
import type { CompressOptions } from './compressImage';

export const PORTRAIT_SIDE = 256;
export const MAX_ZOOM = 8;

/** The database allows 60 000 bytes. */
export const PORTRAIT_OPTIONS: CompressOptions = {
  maxSide: PORTRAIT_SIDE,
  targetBytes: 60_000,
};

export type PortraitView = {
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  /** 1 shows the largest square the picture holds; 2 shows half of its side. */
  zoom: number;
};

export type PortraitCrop = {
  sourceX: number;
  sourceY: number;
  sourceSide: number;
  size: number;
};

const isPositive = (value: number) => Number.isFinite(value) && value > 0;

/** Always inside the picture. */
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
