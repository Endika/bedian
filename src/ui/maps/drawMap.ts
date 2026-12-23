import { placeBackground } from '../../application/board/editor/calibration';
import type { Window } from '../../application/board/editor/viewport';
import type { FogShade } from '../../application/board/table/fogShade';
import type { GridMap, Material, Terrain } from '../../domain/board/GridMap';
import {
  type BackgroundLayer,
  type DrawContext,
  type Frame,
  type Palette,
  TEXTURE_CELL_PX,
  type Textures,
} from './drawContext';
import { drawFloor } from './drawFloor';
import { drawProps } from './drawProps';
import { drawEdges } from './drawWalls';
import { drawZones } from './drawZones';
import { fillScaled } from './tileKit';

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
