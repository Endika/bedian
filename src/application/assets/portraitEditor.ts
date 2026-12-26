import { cropPortrait, type PortraitCrop, type PortraitView } from './cropPortrait';

export type PortraitCutter = (image: CanvasImageSource, crop: PortraitCrop) => Promise<Blob | null>;

export type Picked = { width: number; height: number };

/** Zoom is 1 to `MAX_ZOOM`; x and y are 0 to 100 % of the picture. */
export type PortraitControls = { zoom: number; x: number; y: number };

export const ZOOM_STEP = 0.1;

export const START_CONTROLS: PortraitControls = { zoom: 1, x: 50, y: 50 };

const viewOf = (picked: Picked, controls: PortraitControls): PortraitView => ({
  width: picked.width,
  height: picked.height,
  centerX: (picked.width * controls.x) / 100,
  centerY: (picked.height * controls.y) / 100,
  zoom: controls.zoom,
});

export type Preview = { crop: PortraitCrop; backgroundSize: string; backgroundPosition: string };

export function previewOf(
  picked: Picked,
  controls: PortraitControls,
  size: number,
): Preview | null {
  const crop = cropPortrait(viewOf(picked, controls));
  if (!crop) return null;
  const scale = size / crop.sourceSide;
  return {
    crop,
    backgroundSize: `${picked.width * scale}px ${picked.height * scale}px`,
    backgroundPosition: `${-crop.sourceX * scale}px ${-crop.sourceY * scale}px`,
  };
}
