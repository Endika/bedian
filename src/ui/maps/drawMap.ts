import type { Window } from '../../application/board/editor/viewport';
import { horizontalIndex, verticalIndex } from '../../domain/board/edges';
import type { Edge, GridMap, Terrain } from '../../domain/board/GridMap';
import { drawZones } from './drawEntities';

/** What a fill or a stroke can be painted with. */
export type Paint = string | CanvasPattern | CanvasGradient;

/** A gradient as the editor builds it; a fake stands in for it in tests. */
export type Gradient = { addColorStop(offset: number, color: string): void };

/** The part of a 2D canvas context the editor draws with; a fake that records the calls stands in for it in tests. */
export type DrawContext = {
  fillStyle: Paint;
  strokeStyle: Paint;
  lineWidth: number;
  lineCap: 'butt' | 'round' | 'square';
  lineJoin: 'bevel' | 'round' | 'miter';
  globalAlpha: number;
  globalCompositeOperation: GlobalCompositeOperation;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetY: number;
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
  clip(): void;
  arc(x: number, y: number, radius: number, start: number, end: number): void;
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void;
  fillText(text: string, x: number, y: number, maxWidth?: number): void;
  strokeText(text: string, x: number, y: number, maxWidth?: number): void;
  measureText(text: string): { width: number };
  setLineDash(segments: number[]): void;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  scale(x: number, y: number): void;
  createPattern(image: CanvasImageSource, repetition: 'repeat'): CanvasPattern | null;
  createRadialGradient(
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number,
  ): Gradient;
  drawImage(image: CanvasImageSource, x: number, y: number, width: number, height: number): void;
};

export type Palette = {
  ground: string;
  /** The light and dark mottling of the ground texture. */
  groundLight: string;
  groundDark: string;
  grid: string;
  ink: string;
  /** The halo around walls and marks that holds them apart from any ground. */
  paper: string;
  wall: string;
  wallCase: string;
  door: string;
  glass: string;
  accent: string;
  gold: string;
  difficult: string;
  difficultDetail: string;
  water: string;
  waterDeep: string;
  waterDetail: string;
  impassable: string;
  impassableDetail: string;
  zoneTrap: string;
  zoneSecret: string;
  zoneTrigger: string;
  zoneArea: string;
  chip: string;
  sideParty: string;
  sideFoe: string;
  sideNeutral: string;
  sideAmbient: string;
  tokenBody: string;
  tokenText: string;
  tokenEdge: string;
  shadow: string;
  previewWall: string;
  previewDoor: string;
  previewWindow: string;
  previewSecret: string;
  previewEraser: string;
};

/** The fills each kind of ground is painted with: textures when the browser can make them, plain colours otherwise. */
export type Textures = {
  ground: Paint;
  difficult: Paint;
  water: Paint;
  impassable: Paint;
};

/** Where the map is drawn: its top left corner on the surface, the size of a cell and the cells to draw. */
export type Frame = {
  cellPx: number;
  /** Device pixels per CSS pixel: surfaces are bigger than they look so that lines stay sharp. */
  pixelRatio: number;
  x: number;
  y: number;
  /** The size of the surface in CSS pixels. */
  width: number;
  height: number;
  range: Window;
};

/** Backing pixels a canvas may have: past about 16.7 million iOS WebKit shows nothing, so stay under 16 million. */
export const MAX_BACKING_PIXELS = 16_000_000;

/** The pixel ratio to draw a `width` by `height` CSS pixel canvas at: the screen's, unless that is over the area cap. */
export const backingRatio = (devicePixelRatio: number, width: number, height: number): number =>
  Math.min(devicePixelRatio, Math.sqrt(MAX_BACKING_PIXELS / (width * height)));

/** The textures are drawn at 32 px a cell and grow and shrink with the zoom, as a printed map would. */
export const TEXTURE_CELL_PX = 32;
/** A wall is this share of a cell thick, never thinner than `MIN_WALL`. */
const WALL_SHARE = 0.11;
const MIN_WALL = 3;
/** The least half-thickness of a door leaf, so that it still reads at small zoom. */
const MIN_LEAF_HALF = 3;
const DASH = [6, 4];

export type Segment = { x1: number; y1: number; x2: number; y2: number };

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

function pathBetween(ctx: DrawContext, s: Segment, from: number, to: number): void {
  const a = lerp(s, from);
  const b = lerp(s, to);
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
}

export const wallWidth = (cellPx: number): number => Math.max(MIN_WALL, cellPx * WALL_SHARE);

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

/** Strokes the path twice, a wide case under a narrow core, so that the line reads on any ground. */
function cased(ctx: DrawContext, width: number, palette: Palette, core: string) {
  ctx.strokeStyle = palette.wallCase;
  ctx.lineWidth = width + 3;
  ctx.stroke();
  ctx.strokeStyle = core;
  ctx.lineWidth = width;
  ctx.stroke();
}

/**
 * The doorways, windows and secret doors (the walls go in one path elsewhere). Each kind has its own
 * shape, so they tell apart without colour: a window is two stubs of wall bridged by a thin pane; a door
 * is two stubs and a leaf, crossed by a line when closed, solid when locked and swung at right angles
 * when open; a secret door is the same with dashed stubs.
 */
function drawOpening(
  ctx: DrawContext,
  edge: Exclude<Edge, { kind: 'none' } | { kind: 'wall' }>,
  s: Segment,
  cellPx: number,
  palette: Palette,
) {
  const width = wallWidth(cellPx);
  ctx.setLineDash(edge.kind === 'secretDoor' ? DASH : []);
  ctx.beginPath();
  pathBetween(ctx, s, 0, 0.2);
  pathBetween(ctx, s, 0.8, 1);
  cased(ctx, width, palette, palette.wall);
  ctx.setLineDash([]);
  if (edge.kind === 'window') {
    ctx.beginPath();
    pathBetween(ctx, s, 0.2, 0.8);
    cased(ctx, 2, palette, palette.glass);
    return;
  }
  ctx.strokeStyle = palette.ink;
  if (edge.state === 'open') {
    ctx.lineWidth = 3;
    strokeLine(ctx, swungLeaf(s, cellPx));
    return;
  }
  const { x, y, width: across, height } = leaf(s, cellPx);
  ctx.fillStyle = edge.state === 'locked' ? palette.ink : palette.door;
  ctx.fillRect(x, y, across, height);
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, across, height);
  if (edge.state === 'closed') {
    ctx.beginPath();
    pathBetween(ctx, s, 0.2, 0.8);
    ctx.stroke();
  }
}

const TERRAINS: readonly Exclude<Terrain, 'normal'>[] = ['difficult', 'water', 'impassable'];

/** The mark each terrain keeps on every cell, so that it reads without colour: hatching, two waves, a cross. */
function terrainMark(ctx: DrawContext, terrain: Terrain, x: number, y: number, size: number) {
  if (terrain === 'impassable') {
    ctx.moveTo(x + 4, y + 4);
    ctx.lineTo(x + size - 4, y + size - 4);
    ctx.moveTo(x + size - 4, y + 4);
    ctx.lineTo(x + 4, y + size - 4);
  } else if (terrain === 'difficult') {
    for (const share of [0.25, 0.5, 0.75]) {
      ctx.moveTo(x + size * share, y + size);
      ctx.lineTo(x + size, y + size * share);
    }
  } else {
    for (const share of [0.32, 0.64]) {
      const row = y + size * share;
      ctx.moveTo(x + size * 0.15, row);
      ctx.quadraticCurveTo(x + size * 0.325, row - size * 0.1, x + size * 0.5, row);
      ctx.quadraticCurveTo(x + size * 0.675, row + size * 0.1, x + size * 0.85, row);
    }
  }
}

const MARK_COLOUR: Readonly<Record<Exclude<Terrain, 'normal'>, keyof Palette>> = {
  difficult: 'difficultDetail',
  water: 'waterDetail',
  impassable: 'impassableDetail',
};

/** Calls `visit` for each cell in the range that has `terrain`. */
function eachOf(
  map: GridMap,
  range: Window,
  terrain: Terrain,
  visit: (x: number, y: number) => void,
) {
  for (let y = range.row0; y < range.row1; y++) {
    for (let x = range.column0; x < range.column1; x++) {
      if (map.terrain[y * map.width + x] === terrain) visit(x, y);
    }
  }
}

/** A fill scaled with the zoom, over a rectangle in map pixels. */
function fillScaled(
  ctx: DrawContext,
  paint: Paint,
  scale: number,
  path: (ctx: DrawContext, k: number) => void,
) {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = paint;
  ctx.beginPath();
  path(ctx, 1 / scale);
  ctx.fill();
  ctx.restore();
}

/** Each terrain in one path: its texture, then its mark. */
function drawTerrain(
  ctx: DrawContext,
  map: GridMap,
  frame: Frame,
  palette: Palette,
  textures: Textures,
) {
  const { cellPx, range } = frame;
  const scale = cellPx / TEXTURE_CELL_PX;
  for (const terrain of TERRAINS) {
    let any = false;
    fillScaled(ctx, textures[terrain], scale, (c, k) =>
      eachOf(map, range, terrain, (x, y) => {
        any = true;
        c.rect(x * cellPx * k, y * cellPx * k, cellPx * k, cellPx * k);
      }),
    );
    if (!any) continue;
    ctx.beginPath();
    eachOf(map, range, terrain, (x, y) =>
      terrainMark(ctx, terrain, x * cellPx, y * cellPx, cellPx),
    );
    ctx.strokeStyle = palette[MARK_COLOUR[terrain]];
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function drawGrid(ctx: DrawContext, frame: Frame, palette: Palette) {
  const { cellPx } = frame;
  const { column0, column1, row0, row1 } = frame.range;
  ctx.beginPath();
  for (let column = column0; column <= column1; column++) {
    ctx.moveTo(column * cellPx, row0 * cellPx);
    ctx.lineTo(column * cellPx, row1 * cellPx);
  }
  for (let row = row0; row <= row1; row++) {
    ctx.moveTo(column0 * cellPx, row * cellPx);
    ctx.lineTo(column1 * cellPx, row * cellPx);
  }
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Calls `visit` with every edge in the range and its segment in map pixels. */
function eachEdge(map: GridMap, frame: Frame, visit: (edge: Edge, s: Segment) => void) {
  const { cellPx } = frame;
  const { column0, column1, row0, row1 } = frame.range;
  for (let y = row0; y <= row1; y++) {
    for (let x = column0; x < column1; x++) {
      visit(map.edges.horizontal[horizontalIndex(map.width, x, y)] as Edge, {
        x1: x * cellPx,
        y1: y * cellPx,
        x2: (x + 1) * cellPx,
        y2: y * cellPx,
      });
    }
  }
  for (let y = row0; y < row1; y++) {
    for (let x = column0; x <= column1; x++) {
      visit(map.edges.vertical[verticalIndex(map.width, x, y)] as Edge, {
        x1: x * cellPx,
        y1: y * cellPx,
        x2: x * cellPx,
        y2: (y + 1) * cellPx,
      });
    }
  }
}

/** All the walls in one cased path, so that runs join cleanly at corners, then the openings one by one. */
function drawEdges(ctx: DrawContext, map: GridMap, frame: Frame, palette: Palette) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  let any = false;
  eachEdge(map, frame, (edge, s) => {
    if (edge.kind !== 'wall') return;
    any = true;
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
  });
  if (any) cased(ctx, wallWidth(frame.cellPx), palette, palette.wall);
  eachEdge(map, frame, (edge, s) => {
    if (edge.kind !== 'none' && edge.kind !== 'wall') {
      drawOpening(ctx, edge, s, frame.cellPx, palette);
    }
  });
}

/** A zone label may start this many cells to the left of a part being redrawn and reach into it. */
const LABEL_REACH = 4;

/**
 * The still layers of the map, for the cells of the frame: the textured ground, the terrain, the zones,
 * the grid and the walls with their doors and windows. It is drawn into a cache and only redrawn when
 * one of them, the zoom or the colours change; see `refreshOf`. With `part`, only those cells are
 * cleared and drawn again, clipped to them.
 */
export function drawStill(
  ctx: DrawContext,
  map: GridMap,
  whole: Frame,
  palette: Palette,
  textures: Textures,
  part?: Window,
): void {
  const { cellPx } = whole;
  ctx.save();
  ctx.scale(whole.pixelRatio, whole.pixelRatio);
  if (!part) ctx.clearRect(0, 0, whole.width, whole.height);
  ctx.translate(whole.x, whole.y);
  if (part) {
    const x = part.column0 * cellPx;
    const y = part.row0 * cellPx;
    const width = (part.column1 - part.column0) * cellPx;
    const height = (part.row1 - part.row0) * cellPx;
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();
    ctx.clearRect(x, y, width, height);
  }
  const range = part ? { ...part, column0: Math.max(0, part.column0 - LABEL_REACH) } : whole.range;
  const frame = { ...whole, range };
  const scale = cellPx / TEXTURE_CELL_PX;
  fillScaled(ctx, textures.ground, scale, (c, k) =>
    c.rect(
      range.column0 * cellPx * k,
      range.row0 * cellPx * k,
      (range.column1 - range.column0) * cellPx * k,
      (range.row1 - range.row0) * cellPx * k,
    ),
  );
  drawTerrain(ctx, map, frame, palette, textures);
  drawZones(ctx, map, frame, palette);
  drawGrid(ctx, frame, palette);
  drawEdges(ctx, map, frame, palette);
  ctx.restore();
}
