import type { Window } from '../../application/board/editor/viewport';
import { edgeBetween } from '../../domain/board/edges';
import type { GridMap, Material } from '../../domain/board/GridMap';
import type { DrawContext, Frame, Gradient, Palette, Textures } from './drawContext';
import { channelsOf, fillScaled } from './tileKit';

/** How far a material reaches into the cell of a different one, as a share of a cell, and how strongly at the border. */
const FEATHER_DEPTH = 0.4;
const FEATHER_ALPHA = 0.7;

const SIDES = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
] as const;

/** The plain colour a cell shows at its border: that of its material, or of the ground its terrain draws. */
function tintAt(map: GridMap, index: number, palette: Palette, textures: Textures): string {
  const material = map.floor[index] as Material | null;
  if (material !== null) return textures.floor.tint(material);
  switch (map.terrain[index]) {
    case 'difficult':
      return palette.difficult;
    case 'water':
      return palette.water;
    case 'impassable':
      return palette.impassable;
    default:
      return palette.ground;
  }
}

const faded = (colour: string, alpha: number): string => {
  const [r = 0, g = 0, b = 0] = channelsOf(colour);
  return `rgb(${r} ${g} ${b} / ${alpha})`;
};

/** Calls `visit` for each cell of the range, with its index. */
function eachCell(
  map: GridMap,
  range: Window,
  visit: (x: number, y: number, index: number) => void,
) {
  for (let y = range.row0; y < range.row1; y++) {
    for (let x = range.column0; x < range.column1; x++) visit(x, y, y * map.width + x);
  }
}

/** The fill of each material over its cells, one path a material. */
function fillMaterials(
  ctx: DrawContext,
  map: GridMap,
  frame: Frame,
  textures: Textures,
  scale: number,
  alpha: number,
) {
  const { cellPx, range } = frame;
  const used = new Set<Material>();
  eachCell(map, range, (_x, _y, index) => {
    const material = map.floor[index] as Material | null;
    if (material !== null) used.add(material);
  });
  for (const material of used) {
    ctx.globalAlpha = alpha;
    fillScaled(ctx, textures.floor.paint(material), scale, (c, k) =>
      eachCell(map, range, (x, y, index) => {
        if (map.floor[index] === material)
          c.rect(x * cellPx * k, y * cellPx * k, cellPx * k, cellPx * k);
      }),
    );
  }
  ctx.globalAlpha = 1;
}

/** Below this many device pixels a cell, a border of a few pixels is only noise and is not drawn. */
const FEATHER_MIN_CELL_PX = 12;

/**
 * Where a material meets a different one (or plain ground) with nothing between them, each cell takes
 * the colour of the neighbour in a strip that fades towards its own middle, so that the border is a
 * blend and not a line. A wall, a door or a window keeps its two sides apart. The gradient of a colour
 * and a direction is made once, at the origin, and the strips are moved to their edge.
 */
function featherBorders(
  ctx: DrawContext,
  map: GridMap,
  frame: Frame,
  palette: Palette,
  textures: Textures,
  alpha: number,
) {
  const { cellPx, range } = frame;
  if (cellPx * frame.pixelRatio < FEATHER_MIN_CELL_PX) return;
  const depth = cellPx * FEATHER_DEPTH;
  const gradients = new Map<string, Gradient>();
  const gradientOf = (colour: string, dx: number, dy: number): Gradient => {
    const key = `${colour}|${dx}|${dy}`;
    let gradient = gradients.get(key);
    if (!gradient) {
      gradient = ctx.createLinearGradient(0, 0, -dx * depth, -dy * depth);
      gradient.addColorStop(0, faded(colour, FEATHER_ALPHA));
      gradient.addColorStop(1, faded(colour, 0));
      gradients.set(key, gradient);
    }
    return gradient;
  };
  ctx.globalAlpha = alpha;
  eachCell(map, range, (x, y, index) => {
    const mine = map.floor[index];
    for (const { dx, dy } of SIDES) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;
      const other = ny * map.width + nx;
      if (map.floor[other] === mine) continue;
      const address = edgeBetween(map.width, map.height, { x, y }, { x: nx, y: ny });
      if (!address || map.edges[address.axis][address.index]?.kind !== 'none') continue;
      const edgeX = dx > 0 ? (x + 1) * cellPx : x * cellPx;
      const edgeY = dy > 0 ? (y + 1) * cellPx : y * cellPx;
      ctx.translate(edgeX, edgeY);
      ctx.fillStyle = gradientOf(tintAt(map, other, palette, textures), dx, dy) as CanvasGradient;
      const sideways = dx !== 0;
      ctx.fillRect(
        dx > 0 ? -depth : 0,
        dy > 0 ? -depth : 0,
        sideways ? depth : cellPx,
        sideways ? cellPx : depth,
      );
      ctx.translate(-edgeX, -edgeY);
    }
  });
  ctx.globalAlpha = 1;
}

/** The materials of the cells in the frame, with soft edges where they meet; `alpha` is how much of them shows over a picture. */
export function drawFloor(
  ctx: DrawContext,
  map: GridMap,
  frame: Frame,
  palette: Palette,
  textures: Textures,
  scale: number,
  alpha: number,
) {
  fillMaterials(ctx, map, frame, textures, scale, alpha);
  featherBorders(ctx, map, frame, palette, textures, alpha);
}
