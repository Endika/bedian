import { cropPortrait, type PortraitCrop, type PortraitView } from './cropPortrait';

/** Cuts the square of a picture that a crop says into a picture of its own, or null when the browser cannot. */
export type PortraitCutter = (image: CanvasImageSource, crop: PortraitCrop) => Promise<Blob | null>;

/** A picture the person picked, by its size in pixels as the browser shows it. */
export type Picked = { width: number; height: number };

/**
 * What the three sliders of the editor say: how close to look (1 to `MAX_ZOOM`), and where the centre of the
 * portrait falls on the picture, from 0 to 100 % of its width and of its height.
 */
export type PortraitControls = { zoom: number; x: number; y: number };

export const ZOOM_STEP = 0.1;

/** The picture whole, centred. */
export const START_CONTROLS: PortraitControls = { zoom: 1, x: 50, y: 50 };

/** The view of the picture that the controls ask for. */
export const viewOf = (picked: Picked, controls: PortraitControls): PortraitView => ({
  width: picked.width,
  height: picked.height,
  centerX: (picked.width * controls.x) / 100,
  centerY: (picked.height * controls.y) / 100,
  zoom: controls.zoom,
});

/** What the person sees of the crop: the picture as the background of a round window of `size` pixels. */
export type Preview = { crop: PortraitCrop; backgroundSize: string; backgroundPosition: string };

/** The crop the controls ask for and how to show it in a window of `size` pixels, or null when the picture makes no sense. */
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
