import type { Selection } from '../../application/board/editor/entities';
import { type Cell, horizontalIndex, verticalIndex } from '../../domain/board/edges';
import type { Edge, GridMap, Terrain } from '../../domain/board/GridMap';
import { drawLightAreas, drawLightGlyphs, drawTokens, drawZones } from './drawEntities';

/** The part of a 2D canvas context the editor draws with; a fake that records the calls stands in for it in tests. */
export type DrawContext = {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  lineCap: 'butt' | 'round' | 'square';
  globalAlpha: number;
  font: string;
  textAlign: 'left' | 'center' | 'right';
  textBaseline: 'top' | 'middle' | 'alphabetic';
  clearRect(x: number, y: number, width: number, height: number): void;
  fillRect(x: number, y: number, width: number, height: number): void;
  rect(x: number, y: number, width: number, height: number): void;
  strokeRect(x: number, y: number, width: number, height: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  stroke(): void;
  fill(): void;
  closePath(): void;
  arc(x: number, y: number, radius: number, start: number, end: number): void;
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void;
  fillText(text: string, x: number, y: number, maxWidth?: number): void;
  strokeText(text: string, x: number, y: number, maxWidth?: number): void;
  setLineDash(segments: number[]): void;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  scale(x: number, y: number): void;
};

export type Palette = {
  paper: string;
  grid: string;
  ink: string;
  accent: string;
  difficult: string;
  water: string;
  impassable: string;
  zoneTrap: string;
  zoneSecret: string;
  zoneTrigger: string;
  zoneArea: string;
  sideParty: string;
  sideFoe: string;
  sideNeutral: string;
  sideAmbient: string;
};

/** What is on screen: the map seen through a window of `width` by `height` CSS pixels scrolled by (`scrollX`, `scrollY`). */
export type View = {
  cellPx: number;
  /** Room left around the map so the outer edges are not cut. */
  margin: number;
  /** Device pixels per CSS pixel: the canvas is bigger than it looks so that lines stay sharp. */
  pixelRatio: number;
  cursor: Cell | null;
  selection: Selection | null;
  scrollX: number;
  scrollY: number;
  width: number;
  height: number;
};

/** The whole map with its margin, in CSS pixels: what the viewport scrolls over. */
export const canvasSize = (map: GridMap, view: Pick<View, 'cellPx' | 'margin'>) => ({
  width: map.width * view.cellPx + 2 * view.margin,
  height: map.height * view.cellPx + 2 * view.margin,
});

/** Backing pixels a canvas may have: past about 16.7 million iOS WebKit shows nothing, so stay under 16 million. */
export const MAX_BACKING_PIXELS = 16_000_000;

/** The pixel ratio to draw a `width` by `height` CSS pixel canvas at: the screen's, unless that is over the area cap. */
export const backingRatio = (devicePixelRatio: number, width: number, height: number): number =>
  Math.min(devicePixelRatio, Math.sqrt(MAX_BACKING_PIXELS / (width * height)));

const WALL_WIDTH = 4;
/** The least half-thickness of a door leaf, so that it still reads at small zoom. */
const MIN_LEAF_HALF = 3;
const DASH = [6, 4];
const SWING_WIDTH = 3;
/** The cursor is two rings, so that it shows on the paper and on every terrain: accent outside, paper inside. */
const CURSOR_OUTER = 3;
const CURSOR_INNER = 2;

type Segment = { x1: number; y1: number; x2: number; y2: number };

function strokeLine(ctx: DrawContext, { x1, y1, x2, y2 }: Segment): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** The point at `share` of the way along a segment. */
const lerp = (s: Segment, share: number) => ({
  x: s.x1 + (s.x2 - s.x1) * share,
  y: s.y1 + (s.y2 - s.y1) * share,
});

function strokeBetween(ctx: DrawContext, s: Segment, from: number, to: number): void {
  const a = lerp(s, from);
  const b = lerp(s, to);
  strokeLine(ctx, { x1: a.x, y1: a.y, x2: b.x, y2: b.y });
}

/** The door leaf: a narrow rectangle laid along the middle of the segment. */
function leaf(s: Segment, cellPx: number) {
  const a = lerp(s, 0.2);
  const b = lerp(s, 0.8);
  const horizontal = s.y1 === s.y2;
  const half = Math.max(cellPx * 0.12, MIN_LEAF_HALF);
  return {
    x: Math.min(a.x, b.x) - (horizontal ? 0 : half),
    y: Math.min(a.y, b.y) - (horizontal ? half : 0),
    width: horizontal ? Math.abs(b.x - a.x) : half * 2,
    height: horizontal ? half * 2 : Math.abs(b.y - a.y),
  };
}

/** An open door: the leaf swung a quarter turn about its hinge, at the start of the gap, to the upper or left side. */
function swungLeaf(s: Segment, cellPx: number): Segment {
  const hinge = lerp(s, 0.2);
  const reach = cellPx * 0.6;
  const horizontal = s.y1 === s.y2;
  return {
    x1: hinge.x,
    y1: hinge.y,
    x2: horizontal ? hinge.x : hinge.x - reach,
    y2: horizontal ? hinge.y - reach : hinge.y,
  };
}

/**
 * One edge. Each kind has its own shape, so they tell apart without colour: a wall is a thick line; a
 * window is a wall with a gap in the middle bridged by a thin line; a door is a wall with a leaf, hollow
 * swung open as a leaf at right angles, crossed by a line when closed and solid when locked; a secret door is the same, dashed.
 */
function drawEdge(ctx: DrawContext, edge: Edge, s: Segment, cellPx: number, palette: Palette) {
  if (edge.kind === 'none') return;
  ctx.strokeStyle = palette.ink;
  ctx.fillStyle = palette.ink;
  ctx.lineWidth = WALL_WIDTH;
  ctx.setLineDash(edge.kind === 'secretDoor' ? DASH : []);

  if (edge.kind === 'wall') {
    strokeLine(ctx, s);
  } else if (edge.kind === 'window') {
    strokeBetween(ctx, s, 0, 0.2);
    strokeBetween(ctx, s, 0.8, 1);
    ctx.lineWidth = 1.5;
    strokeBetween(ctx, s, 0.2, 0.8);
  } else {
    strokeBetween(ctx, s, 0, 0.2);
    strokeBetween(ctx, s, 0.8, 1);
    if (edge.state === 'open') {
      ctx.lineWidth = SWING_WIDTH;
      strokeLine(ctx, swungLeaf(s, cellPx));
    } else {
      ctx.lineWidth = 2;
      const { x, y, width, height } = leaf(s, cellPx);
      ctx.strokeRect(x, y, width, height);
      if (edge.state === 'closed') strokeBetween(ctx, s, 0.2, 0.8);
      else ctx.fillRect(x, y, width, height);
    }
  }
  ctx.setLineDash([]);
}

function drawTerrain(
  ctx: DrawContext,
  terrain: Terrain,
  x: number,
  y: number,
  size: number,
  palette: Palette,
) {
  if (terrain === 'normal') return;
  ctx.lineWidth = 1.5;
  if (terrain === 'impassable') {
    ctx.fillStyle = palette.impassable;
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = palette.paper;
    strokeLine(ctx, { x1: x + 4, y1: y + 4, x2: x + size - 4, y2: y + size - 4 });
    strokeLine(ctx, { x1: x + size - 4, y1: y + 4, x2: x + 4, y2: y + size - 4 });
  } else if (terrain === 'difficult') {
    ctx.fillStyle = palette.difficult;
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = palette.ink;
    for (const share of [0.25, 0.5, 0.75]) {
      strokeLine(ctx, {
        x1: x + size * share,
        y1: y + size,
        x2: x + size,
        y2: y + size * share,
      });
    }
  } else {
    ctx.fillStyle = palette.water;
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = palette.ink;
    for (const share of [0.3, 0.6]) {
      strokeBetween(
        ctx,
        { x1: x + size * 0.15, y1: y + size * share, x2: x + size * 0.85, y2: y + size * share },
        0,
        1,
      );
    }
  }
}

/** The cells and lines of the map that fall inside the window, as half-open ranges of columns and rows. */
function visibleRange(map: GridMap, view: View) {
  const { cellPx, margin } = view;
  const first = (scroll: number) => Math.floor((scroll - margin) / cellPx);
  const last = (scroll: number, size: number) => Math.ceil((scroll - margin + size) / cellPx);
  return {
    column0: Math.max(0, first(view.scrollX)),
    column1: Math.min(map.width, last(view.scrollX, view.width)),
    row0: Math.max(0, first(view.scrollY)),
    row1: Math.min(map.height, last(view.scrollY, view.height)),
  };
}

/** Paints the editing surface as seen through the window: terrain, grid, edges and the keyboard cursor, only for what shows. */
export function drawMap(ctx: DrawContext, map: GridMap, view: View, palette: Palette): void {
  const { cellPx, margin } = view;
  const range = visibleRange(map, view);
  const { column0, column1, row0, row1 } = range;
  ctx.save();
  ctx.scale(view.pixelRatio, view.pixelRatio);
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.clearRect(0, 0, view.width, view.height);
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.translate(margin - view.scrollX, margin - view.scrollY);

  for (let y = row0; y < row1; y++) {
    for (let x = column0; x < column1; x++) {
      const terrain = map.terrain[y * map.width + x] as Terrain;
      drawTerrain(ctx, terrain, x * cellPx, y * cellPx, cellPx, palette);
    }
  }

  drawZones(ctx, map, view, palette, range);
  drawLightAreas(ctx, map, view, palette, range);

  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  for (let column = column0; column <= column1; column++) {
    strokeLine(ctx, {
      x1: column * cellPx,
      y1: row0 * cellPx,
      x2: column * cellPx,
      y2: row1 * cellPx,
    });
  }
  for (let row = row0; row <= row1; row++) {
    strokeLine(ctx, {
      x1: column0 * cellPx,
      y1: row * cellPx,
      x2: column1 * cellPx,
      y2: row * cellPx,
    });
  }

  for (let y = row0; y <= row1; y++) {
    for (let x = column0; x < column1; x++) {
      const edge = map.edges.horizontal[horizontalIndex(map.width, x, y)] as Edge;
      drawEdge(
        ctx,
        edge,
        { x1: x * cellPx, y1: y * cellPx, x2: (x + 1) * cellPx, y2: y * cellPx },
        cellPx,
        palette,
      );
    }
  }
  for (let y = row0; y < row1; y++) {
    for (let x = column0; x <= column1; x++) {
      const edge = map.edges.vertical[verticalIndex(map.width, x, y)] as Edge;
      drawEdge(
        ctx,
        edge,
        { x1: x * cellPx, y1: y * cellPx, x2: x * cellPx, y2: (y + 1) * cellPx },
        cellPx,
        palette,
      );
    }
  }

  drawTokens(ctx, map, view, palette, range);
  drawLightGlyphs(ctx, map, view, palette, range);

  if (view.cursor) {
    const x = view.cursor.x * cellPx;
    const y = view.cursor.y * cellPx;
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = CURSOR_OUTER;
    ctx.strokeRect(x + 2, y + 2, cellPx - 4, cellPx - 4);
    ctx.strokeStyle = palette.paper;
    ctx.lineWidth = CURSOR_INNER;
    ctx.strokeRect(x + 5, y + 5, cellPx - 10, cellPx - 10);
  }
  ctx.restore();
}
