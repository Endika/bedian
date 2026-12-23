import {
  CALIBRATION_CELLS,
  type Grid,
  type ImageSize,
  type Rect,
} from '../../../application/board/editor/calibration';
import { type ImageView, toScreenPoint } from '../../../application/board/editor/imageView';
import type { Size } from '../../../application/board/editor/viewport';
import type { BackgroundLayer, DrawContext, Palette } from '../drawContext';

/** Grid lines closer than this on the screen are a haze, not a guide: they are left out until the picture is magnified. */
export const MIN_LINE_GAP = 4;
/** How much the picture outside the map is dimmed. */
const DIM = 0.45;

export type CalibratorScene = {
  image: BackgroundLayer;
  view: ImageView;
  screen: Size;
  pixelRatio: number;
  grid: Grid;
  /** The size of the map in cells. */
  map: ImageSize;
  /** The box being dragged or last dragged, in picture pixels. */
  box: Rect | null;
};

/** A line on the middle of a device pixel, so that it is sharp. */
const crisp = (value: number, ratio: number): number => (Math.round(value * ratio) + 0.5) / ratio;

function gridLines(ctx: DrawContext, scene: CalibratorScene) {
  const { grid, view, image, pixelRatio } = scene;
  const top = toScreenPoint(view, { x: 0, y: 0 });
  const bottom = toScreenPoint(view, { x: image.width, y: image.height });
  ctx.beginPath();
  for (let x = grid.offsetX; x <= image.width; x += grid.cellPx) {
    const at = crisp(toScreenPoint(view, { x, y: 0 }).x, pixelRatio);
    ctx.moveTo(at, top.y);
    ctx.lineTo(at, bottom.y);
  }
  for (let y = grid.offsetY; y <= image.height; y += grid.cellPx) {
    const at = crisp(toScreenPoint(view, { x: 0, y }).y, pixelRatio);
    ctx.moveTo(top.x, at);
    ctx.lineTo(bottom.x, at);
  }
}

function boxGuides(ctx: DrawContext, box: Rect, view: ImageView) {
  const from = toScreenPoint(view, box);
  const to = toScreenPoint(view, { x: box.x + box.width, y: box.y + box.height });
  const width = to.x - from.x;
  const height = to.y - from.y;
  ctx.fillRect(from.x, from.y, width, height);
  ctx.globalAlpha = 1;
  ctx.beginPath();
  for (let part = 1; part < CALIBRATION_CELLS; part++) {
    const x = from.x + (width * part) / CALIBRATION_CELLS;
    const y = from.y + (height * part) / CALIBRATION_CELLS;
    ctx.moveTo(x, from.y);
    ctx.lineTo(x, to.y);
    ctx.moveTo(from.x, y);
    ctx.lineTo(to.x, y);
  }
  ctx.stroke();
  ctx.strokeRect(from.x, from.y, width, height);
}

/**
 * The picture with the grid over it as it would sit under the map: the part the map covers shows at
 * full strength with its border, what is left over is dimmed, the grid lines have a light case so that
 * they read on any picture, and the box being dragged shows its thirds, which are the cells it must hold.
 */
export function drawCalibrator(ctx: DrawContext, scene: CalibratorScene, palette: Palette): void {
  const { image, view, screen, pixelRatio, grid, map, box } = scene;
  const corner = toScreenPoint(view, { x: 0, y: 0 });
  const width = image.width * view.scale;
  const height = image.height * view.scale;
  ctx.save();
  ctx.scale(pixelRatio, pixelRatio);
  ctx.fillStyle = palette.ground;
  ctx.fillRect(0, 0, screen.width, screen.height);
  ctx.drawImage(image.source, corner.x, corner.y, width, height);

  ctx.beginPath();
  ctx.rect(corner.x - 1, corner.y - 1, width + 2, height + 2);
  ctx.clip();

  const inside = toScreenPoint(view, { x: grid.offsetX, y: grid.offsetY });
  const covered = {
    width: map.width * grid.cellPx * view.scale,
    height: map.height * grid.cellPx * view.scale,
  };
  ctx.save();
  ctx.globalAlpha = DIM;
  ctx.fillStyle = palette.paper;
  ctx.fillRect(corner.x, corner.y, width, height);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(inside.x, inside.y, covered.width, covered.height);
  ctx.clip();
  ctx.drawImage(image.source, corner.x, corner.y, width, height);
  ctx.restore();

  if (grid.cellPx * view.scale >= MIN_LINE_GAP) {
    ctx.save();
    ctx.lineCap = 'butt';
    gridLines(ctx, scene);
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = palette.wallCase;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = palette.gold;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(inside.x, inside.y, covered.width, covered.height);
  ctx.restore();

  if (box) {
    ctx.save();
    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    boxGuides(ctx, box, view);
    ctx.restore();
  }
  ctx.restore();
}
