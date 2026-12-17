import type { GridMap } from '../../domain/board/GridMap';
import { propBox } from '../../domain/board/props';
import type { DrawContext, Frame, Palette } from './drawMap';

/** The outline of the icon of a prop, in a 512 by 512 box, by its catalogue id; null when it has none. */
export type PropArt = (propId: string) => Path2D | null;

const ICON_BOX = 512;
/** The share of the narrower side of its footprint that the icon takes. */
const ICON_SHARE = 0.82;
const BASE_ALPHA = 0.5;
const BASE_INSET = 2;

/**
 * The props that lie in view, over the ground: a pad of paper the size of the footprint, so that its
 * cells can be told at a glance, and the icon of the prop on it in ink, turned as the prop is. Their
 * cells are those a pad covers, whatever turn the icon has.
 */
export function drawProps(
  ctx: DrawContext,
  map: GridMap,
  { cellPx, range }: Frame,
  palette: Palette,
  art: PropArt,
): void {
  for (const prop of map.props ?? []) {
    const box = propBox(prop);
    const outline = box && art(prop.propId);
    if (!box || !outline) continue;
    if (
      box.x >= range.column1 ||
      box.x + box.width <= range.column0 ||
      box.y >= range.row1 ||
      box.y + box.height <= range.row0
    ) {
      continue;
    }
    const width = box.width * cellPx;
    const height = box.height * cellPx;
    const left = box.x * cellPx;
    const top = box.y * cellPx;
    ctx.save();
    ctx.globalAlpha = BASE_ALPHA;
    ctx.fillStyle = palette.paper;
    ctx.fillRect(
      left + BASE_INSET,
      top + BASE_INSET,
      width - 2 * BASE_INSET,
      height - 2 * BASE_INSET,
    );
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.ink;
    ctx.translate(left + width / 2, top + height / 2);
    ctx.rotate((prop.rotation * Math.PI) / 180);
    const side = Math.min(width, height) * ICON_SHARE;
    ctx.scale(side / ICON_BOX, side / ICON_BOX);
    ctx.translate(-ICON_BOX / 2, -ICON_BOX / 2);
    ctx.fill(outline);
    ctx.restore();
  }
}

/** The outlines of the icons, made the first time each is asked for. */
export function makePropArt(outlineOf: (propId: string) => string | null): PropArt {
  const made = new Map<string, Path2D | null>();
  return (propId) => {
    if (!made.has(propId)) {
      const d = outlineOf(propId);
      made.set(propId, d === null ? null : new Path2D(d));
    }
    return made.get(propId) ?? null;
  };
}
