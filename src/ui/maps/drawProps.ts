import type { GridMap } from '../../domain/board/GridMap';
import { propById } from '../../domain/board/propCatalog';
import { propBox } from '../../domain/board/props';
import type { DrawContext, Frame } from './drawContext';
import type { Drawing, Shape } from './propDrawing';

export type PropPicture = Omit<Drawing, 'shapes'> & { shapes: (Shape & { path: Path2D })[] };

/** Null when the prop has none. */
export type PropArt = (propId: string) => PropPicture | null;

/** The view box is centred on the origin. */
function paint(ctx: DrawContext, picture: PropPicture, scale: number) {
  ctx.scale(scale, scale);
  ctx.translate(-(picture.x + picture.width / 2), -(picture.y + picture.height / 2));
  for (const shape of picture.shapes) {
    ctx.save();
    ctx.translate(shape.dx, shape.dy);
    ctx.globalAlpha = shape.opacity;
    if (shape.fill !== null) {
      ctx.fillStyle = shape.fill;
      ctx.fill(shape.path);
    }
    if (shape.stroke !== null) {
      ctx.strokeStyle = shape.stroke;
      ctx.lineWidth = shape.strokeWidth;
      ctx.lineCap = shape.cap;
      ctx.setLineDash(shape.dash);
      ctx.stroke(shape.path);
    }
    ctx.restore();
  }
}

/** Flat props (rugs) go first, under the rest; each drawing is fitted to its cells before it is turned. */
export function drawProps(ctx: DrawContext, map: GridMap, frame: Frame, art: PropArt): void {
  const { cellPx, range } = frame;
  for (const flat of [true, false]) {
    for (const prop of map.props ?? []) {
      const box = propBox(prop);
      const picture = box && art(prop.propId);
      if (!box || !picture || (propById(prop.propId)?.flat === true) !== flat) continue;
      if (
        box.x >= range.column1 ||
        box.x + box.width <= range.column0 ||
        box.y >= range.row1 ||
        box.y + box.height <= range.row0
      ) {
        continue;
      }
      const sideways = prop.rotation === 90 || prop.rotation === 270;
      const width = (sideways ? box.height : box.width) * cellPx;
      const height = (sideways ? box.width : box.height) * cellPx;
      ctx.save();
      ctx.translate((box.x + box.width / 2) * cellPx, (box.y + box.height / 2) * cellPx);
      ctx.rotate((prop.rotation * Math.PI) / 180);
      paint(ctx, picture, Math.min(width / picture.width, height / picture.height));
      ctx.restore();
    }
  }
}

/** Made on first use. */
export function makePropArt(drawingOf: (propId: string) => Drawing | null): PropArt {
  const made = new Map<string, PropPicture | null>();
  return (propId) => {
    if (!made.has(propId)) {
      const drawing = drawingOf(propId);
      made.set(
        propId,
        drawing && {
          ...drawing,
          shapes: drawing.shapes.map((shape) => ({ ...shape, path: new Path2D(shape.d) })),
        },
      );
    }
    return made.get(propId) ?? null;
  };
}
