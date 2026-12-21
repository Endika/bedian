import { placeBackground } from '../../application/board/editor/calibration';
import type { Window } from '../../application/board/editor/viewport';
import type { FogShade } from '../../application/board/table/fogShade';
import { horizontalIndex, verticalIndex } from '../../domain/board/edges';
import type { Edge, GridMap, Material, Terrain } from '../../domain/board/GridMap';
import { drawZones } from './drawEntities';
import { drawFloor } from './drawFloor';
import { drawProps, type PropArt } from './drawProps';
import type { Floor } from './floorTextures';
import { fillScaled } from './tileKit';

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
  imageSmoothingQuality: 'low' | 'medium' | 'high';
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
  stroke(path?: Path2D): void;
  fill(path?: Path2D): void;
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
  rotate(angle: number): void;
  createPattern(image: CanvasImageSource, repetition: 'repeat'): CanvasPattern | null;
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): Gradient;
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
  /** The fog over what the party has not seen: near black, a little warm. */
  fog: string;
  /** By night, the grid and walls drawn over the fog on what the party remembers: a cool grey, at least 3:1 off the black of the unexplored. */
  fogMemory: string;
  previewWall: string;
  previewDoor: string;
  previewWindow: string;
  previewSecret: string;
  previewEraser: string;
};

/** The picture under the grid, as the browser has it: what to draw and its size in its own pixels. */
export type BackgroundLayer = { source: CanvasImageSource; width: number; height: number };

/** The fills each kind of ground is painted with: textures when the browser can make them, plain colours otherwise. */
export type Textures = {
  ground: Paint;
  difficult: Paint;
  water: Paint;
  impassable: Paint;
  /** The fills of the materials of the floor, made the first time each is asked for. */
  floor: Floor;
  /** The top-down pictures of the props. */
  props: PropArt;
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
const DASH = [6, 4];

export type Segment = { x1: number; y1: number; x2: number; y2: number };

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

/** Strokes the path twice, a wide case under a narrow core, so that the line reads on any ground. */
function cased(ctx: DrawContext, width: number, palette: Palette, core: string) {
  ctx.strokeStyle = palette.wallCase;
  ctx.lineWidth = width + 3;
  ctx.stroke();
  ctx.strokeStyle = core;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** The radius of the badge of a door: a fifth of a cell, between 7 and 13 px. */
export const doorBadge = (cellPx: number): number => Math.max(7, Math.min(cellPx * 0.2, 13));

type DoorEdge = Extract<Edge, { kind: 'door' | 'secretDoor' }>;

/**
 * The glyph of a door inside its badge, in ink: a door with its knob when closed, filled with a light
 * keyhole when locked, and standing ajar in its frame when open.
 */
function doorGlyph(
  ctx: DrawContext,
  state: DoorEdge['state'],
  cx: number,
  cy: number,
  r: number,
  palette: Palette,
) {
  const w = r * 0.5;
  const h = r * 0.66;
  ctx.strokeStyle = palette.ink;
  ctx.fillStyle = palette.ink;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (state === 'open') {
    ctx.rect(cx - w, cy - h, w * 2, h * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - w, cy - h);
    ctx.lineTo(cx + w * 0.35, cy - h * 0.72);
    ctx.lineTo(cx + w * 0.35, cy + h * 1.12);
    ctx.lineTo(cx - w, cy + h);
    ctx.closePath();
    ctx.fill();
    return;
  }
  ctx.rect(cx - w, cy - h, w * 2, h * 2);
  if (state === 'locked') {
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy - h * 0.12, r * 0.13, 0, Math.PI * 2);
    ctx.rect(cx - r * 0.05, cy - h * 0.12, r * 0.1, h * 0.5);
    ctx.fillStyle = palette.chip;
    ctx.fill();
    return;
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + w * 0.45, cy + h * 0.1, Math.max(1, r * 0.09), 0, Math.PI * 2);
  ctx.fill();
}

/**
 * The doorways, windows and secret doors (the walls go in one path elsewhere). With `stubs` false only
 * the badge of a door is drawn, without the wall it sits in. Each kind has its own
 * shape, so they tell apart without colour: a window is two stubs of wall bridged by a thin pane; a door
 * is two stubs and a round badge in the gap with a door in it, closed, locked or ajar; a secret door is
 * the same with dashed stubs and a dashed badge. The badge is drawn as paths, so it is sharp at any zoom.
 */
function drawOpening(
  ctx: DrawContext,
  edge: Exclude<Edge, { kind: 'none' } | { kind: 'wall' }>,
  s: Segment,
  cellPx: number,
  palette: Palette,
  stubs: boolean,
) {
  const secret = edge.kind === 'secretDoor';
  if (stubs) {
    ctx.setLineDash(secret ? DASH : []);
    ctx.beginPath();
    pathBetween(ctx, s, 0, 0.2);
    pathBetween(ctx, s, 0.8, 1);
    cased(ctx, wallWidth(cellPx), palette, palette.wall);
    ctx.setLineDash([]);
  }
  if (edge.kind === 'window') {
    ctx.beginPath();
    pathBetween(ctx, s, 0.2, 0.8);
    cased(ctx, 2, palette, palette.glass);
    return;
  }
  const { x, y } = lerp(s, 0.5);
  const r = doorBadge(cellPx);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = palette.chip;
  ctx.fill();
  ctx.strokeStyle = palette.wallCase;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.setLineDash(secret ? [3, 2.5] : []);
  ctx.strokeStyle = secret ? palette.previewSecret : palette.door;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
  doorGlyph(ctx, edge.state, x, y, r, palette);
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

/** Calls `visit` for each cell in the range that has `terrain`, and for which `only` holds. */
function eachOf(
  map: GridMap,
  range: Window,
  terrain: Terrain,
  visit: (x: number, y: number) => void,
  only: (index: number) => boolean,
) {
  for (let y = range.row0; y < range.row1; y++) {
    for (let x = range.column0; x < range.column1; x++) {
      const index = y * map.width + x;
      if (map.terrain[index] === terrain && only(index)) visit(x, y);
    }
  }
}

/** The materials that already look like hard going, where the hatching of difficult terrain would only dirty them. */
const SLOW_LOOKING = new Set<Material | null>(['ice', 'snow', 'shallow']);
/** How much of its mark difficult terrain keeps over those materials. */
const SOFT_MARK_ALPHA = 0.3;

/**
 * The texture of each terrain on the cells that have no material, then the materials with their soft
 * edges, then the mark each terrain keeps on all of its cells so that it reads without colour.
 */
function drawTerrain(
  ctx: DrawContext,
  map: GridMap,
  frame: Frame,
  palette: Palette,
  textures: Textures,
  fillAlpha: number,
) {
  const { cellPx, range } = frame;
  const scale = cellPx / TEXTURE_CELL_PX;
  for (const terrain of TERRAINS) {
    ctx.globalAlpha = fillAlpha;
    fillScaled(ctx, textures[terrain], scale, (c, k) =>
      eachOf(
        map,
        range,
        terrain,
        (x, y) => c.rect(x * cellPx * k, y * cellPx * k, cellPx * k, cellPx * k),
        (index) => map.floor[index] === null,
      ),
    );
    ctx.globalAlpha = 1;
  }
  drawFloor(ctx, map, frame, palette, textures, scale, fillAlpha);
  for (const terrain of TERRAINS) {
    for (const soft of [false, true]) {
      let any = false;
      ctx.beginPath();
      const slow = (index: number) => SLOW_LOOKING.has(map.floor[index] ?? null) === soft;
      eachOf(
        map,
        range,
        terrain,
        (x, y) => {
          any = true;
          terrainMark(ctx, terrain, x * cellPx, y * cellPx, cellPx);
        },
        (index) => (terrain === 'difficult' ? slow(index) : !soft),
      );
      if (!any) continue;
      ctx.strokeStyle = palette[MARK_COLOUR[terrain]];
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = soft ? SOFT_MARK_ALPHA : 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

/** How much of the texture of a terrain shows over a picture: enough to read it, not enough to hide the drawing. */
const TERRAIN_OVER_PICTURE = 0.55;
/** With a picture under it the grid gets a light case so that it reads on dark and on light drawings alike. */
const GRID_CASE_WIDTH = 3;
const GRID_CASE_ALPHA = 0.4;

/** Draws the picture over the cells of the range, scaled so that its grid lines are the lines of the map. */
function drawBackground(ctx: DrawContext, map: GridMap, frame: Frame, layer: BackgroundLayer) {
  const { cellPx } = frame;
  const { column0, column1, row0, row1 } = frame.range;
  const place = placeBackground(map.grid, cellPx, layer);
  ctx.save();
  ctx.beginPath();
  ctx.rect(column0 * cellPx, row0 * cellPx, (column1 - column0) * cellPx, (row1 - row0) * cellPx);
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(layer.source, place.x, place.y, place.width, place.height);
  ctx.restore();
}

/** Whether the walls and windows of the map are drawn, on the same terms as its grid; the doors always are. */
export const isWallsDrawn = (map: GridMap, background: BackgroundLayer | null): boolean =>
  background === null || map.wallsShown;

/** Whether the grid of the map is drawn: always without a picture, as then there is nothing else to see, and as the map says with one. */
export const isGridDrawn = (map: GridMap, background: BackgroundLayer | null): boolean =>
  background === null || map.gridShown;

function drawGrid(ctx: DrawContext, frame: Frame, palette: Palette, cased: boolean) {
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
  if (cased) {
    ctx.save();
    ctx.globalAlpha = GRID_CASE_ALPHA;
    ctx.strokeStyle = palette.paper;
    ctx.lineWidth = GRID_CASE_WIDTH;
    ctx.stroke();
    ctx.restore();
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

/** Calls `visit` with the segment, in map pixels, of every diagonal wall in the range, from corner to corner of its cell. */
function eachDiagonal(map: GridMap, frame: Frame, visit: (s: Segment) => void) {
  const { cellPx } = frame;
  const { column0, column1, row0, row1 } = frame.range;
  for (let y = row0; y < row1; y++) {
    for (let x = column0; x < column1; x++) {
      const diagonal = map.diagonals[y * map.width + x];
      if (diagonal === 'none') continue;
      const slash = diagonal === 'slash';
      visit({
        x1: x * cellPx,
        y1: (slash ? y + 1 : y) * cellPx,
        x2: (x + 1) * cellPx,
        y2: (slash ? y : y + 1) * cellPx,
      });
    }
  }
}

/** How much the walls step back while another layer is being worked on; they stay well over 3:1. */
const QUIET_WALLS = 0.72;

/**
 * All the walls in one cased path, so that runs join cleanly at corners, then the openings one by one.
 * With `focus` (a wall tool is in hand) they are at full strength and their joints and loose ends are
 * marked with nodes, as Foundry shows them; otherwise they step back a little. Without `walls` only
 * the badges of the doors are drawn, as a door is always there to be seen and clicked.
 */
function drawEdges(
  ctx: DrawContext,
  map: GridMap,
  frame: Frame,
  palette: Palette,
  focus: boolean,
  walls: boolean,
) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = focus ? 1 : QUIET_WALLS;
  ctx.beginPath();
  let any = false;
  eachEdge(map, frame, (edge, s) => {
    if (!walls || edge.kind !== 'wall') return;
    any = true;
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
  });
  if (walls) {
    eachDiagonal(map, frame, (s) => {
      any = true;
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
    });
  }
  if (any) cased(ctx, wallWidth(frame.cellPx), palette, palette.wall);
  ctx.globalAlpha = 1;
  eachEdge(map, frame, (edge, s) => {
    if (edge.kind === 'none' || edge.kind === 'wall') return;
    if (walls || edge.kind !== 'window') drawOpening(ctx, edge, s, frame.cellPx, palette, walls);
  });
  if (focus && walls) drawNodes(ctx, map, frame, palette);
}

/**
 * The nodes of the walls in range: every point where an edge ends, turns or branches, not where a
 * straight run just passes through.
 */
function drawNodes(ctx: DrawContext, map: GridMap, frame: Frame, palette: Palette) {
  const { cellPx } = frame;
  const across = new Map<string, number>();
  const down = new Map<string, number>();
  const count = (where: Map<string, number>, x: number, y: number) => {
    const key = `${x},${y}`;
    where.set(key, (where.get(key) ?? 0) + 1);
  };
  eachEdge(map, frame, (edge, s) => {
    if (edge.kind === 'none') return;
    const where = s.y1 === s.y2 ? across : down;
    count(where, s.x1, s.y1);
    count(where, s.x2, s.y2);
  });
  const radius = Math.max(2.5, cellPx * 0.07);
  ctx.beginPath();
  for (const key of new Set([...across.keys(), ...down.keys()])) {
    const h = across.get(key) ?? 0;
    const v = down.get(key) ?? 0;
    if ((h === 2 && v === 0) || (h === 0 && v === 2)) continue;
    const [x, y] = key.split(',').map(Number) as [number, number];
    ctx.moveTo(x + radius, y);
    ctx.arc(x, y, radius, 0, Math.PI * 2);
  }
  ctx.fillStyle = palette.gold;
  ctx.fill();
  ctx.strokeStyle = palette.wallCase;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/**
 * By night the remembered cells are told from the unexplored by their lines alone: over the fog, only on
 * the cells `shade` marks as remembered, the grid (when `withGrid`), the walls (when `withWalls`) and the doors in the muted colour of the memory.
 */
export function drawMemoryTrace(
  ctx: DrawContext,
  map: GridMap,
  frame: Frame,
  palette: Palette,
  shade: FogShade,
  withGrid: boolean,
  withWalls: boolean,
) {
  const trace = {
    ...palette,
    grid: palette.fogMemory,
    wall: palette.fogMemory,
    door: palette.fogMemory,
    glass: palette.fogMemory,
  };
  ctx.save();
  ctx.beginPath();
  shade.memory.forEach((remembered, index) => {
    if (remembered === 1) {
      ctx.rect(
        (index % shade.width) * frame.cellPx,
        Math.floor(index / shade.width) * frame.cellPx,
        frame.cellPx,
        frame.cellPx,
      );
    }
  });
  ctx.clip();
  if (withGrid) drawGrid(ctx, frame, trace, false);
  drawEdges(ctx, map, frame, trace, true, withWalls);
  ctx.restore();
}

/** A zone label may start this many cells to the left of a part being redrawn and reach into it. */
const LABEL_REACH = 4;

/**
 * The still layers of the map, for the cells of the frame: the textured ground, the terrain, the props (a rug first, on the ground), the zones,
 * the picture under the grid when the map has one, the grid and the walls with their doors and windows. It is drawn into a cache and only redrawn when
 * one of them, the zoom, the colours or the layer in hand change; see `refreshOf`. With `part`, only
 * those cells are cleared and drawn again, clipped to them. With `edgeFocus`, the walls come forward.
 */
export function drawStill(
  ctx: DrawContext,
  map: GridMap,
  whole: Frame,
  palette: Palette,
  textures: Textures,
  {
    part,
    edgeFocus = false,
    background = null,
  }: { part?: Window; edgeFocus?: boolean; background?: BackgroundLayer | null } = {},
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
  if (background) drawBackground(ctx, map, frame, background);
  drawTerrain(ctx, map, frame, palette, textures, background ? TERRAIN_OVER_PICTURE : 1);
  drawProps(ctx, map, frame, textures.props);
  drawZones(ctx, map, frame, palette);
  if (isGridDrawn(map, background)) drawGrid(ctx, frame, palette, background !== null);
  drawEdges(ctx, map, frame, palette, edgeFocus, isWallsDrawn(map, background));
  ctx.restore();
}
