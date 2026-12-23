import type { AmbienceLayer, GridMap } from '../../domain/board/GridMap';
import type { DrawContext, Frame } from './drawMap';
import { type CellRect, cellRects } from './glowReach';

const TAU = Math.PI * 2;

/** The most pieces one layer draws in a frame; a bigger layer thins them out evenly instead of drawing more. */
export const AMBIENCE_CAPS = { water: 240, mist: 60, rain: 320, dust: 140 } as const;

const GLINT_COLOR = '#ffffff';
/** From the heart of a wisp out to nothing at its rim, so that wisps that overlap read as one mist. */
const MIST_FADE = [
  [0, '#e4ecf2'],
  [0.4, '#e4ecf2b3'],
  [0.7, '#e4ecf240'],
  [1, '#e4ecf200'],
] as const;
const RAIN_COLOR = '#bcd4f2';
const DUST_COLOR = '#ffe7ae';

const GLINT_ALPHA = 0.6;
const GLINT_PERIOD_SECONDS = 2.4;
const MIST_ALPHAS: readonly number[] = [0, 0.09, 0.144, 0.2];
const MIST_DRIFT_SECONDS = 22;
const MIST_MAX_RADIUS = 4.2;
const RAIN_ALPHA = 0.55;
const RAIN_SPEEDS: readonly number[] = [0, 1.7, 2.1, 2.5];
const DUST_LIT_ALPHA = 0.7;
const DUST_UNLIT_ALPHA = 0.22;
/** How far a mote strays from its place, and how far apart the places of a cell are, in cells: together they keep it in its cell. */
const DUST_DRIFT = 0.3;
const DUST_SPREAD = 0.36;

/** Whole numbers from a pair of whole numbers, the same on every call: no state, so that any time can be drawn alone. */
export function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

/** A number from 0 up to but not including 1, from the pair. */
export const unit = (a: number, b: number): number => hash(a, b) / 4294967296;

/** How many of 1024 pieces stay so that `count` cells with `perCell` pieces each draw about `cap`. */
const keepOf = (cap: number, count: number, perCell: number): number =>
  Math.min(1024, Math.floor((1024 * cap) / (count * perCell)));

const kept = (cell: number, piece: number, keep: number): boolean =>
  (hash(cell, piece * 8 + 7) & 1023) < keep;

const fract = (value: number): number => value - Math.floor(value);

function visible(frame: Frame, column: number, row: number): boolean {
  const { range } = frame;
  return column >= range.column0 && column < range.column1 && row >= range.row0 && row < range.row1;
}

function drawWater(
  ctx: DrawContext,
  layer: AmbienceLayer,
  map: GridMap,
  frame: Frame,
  time: number,
) {
  const { cellPx } = frame;
  const { cells, intensity } = layer;
  const keep = keepOf(AMBIENCE_CAPS.water, cells.length, intensity);
  const length = cellPx * 0.3;
  const thick = Math.max(1, cellPx * 0.045);
  ctx.fillStyle = GLINT_COLOR;
  for (let at = 0; at < cells.length; at++) {
    const cell = cells[at] as number;
    const column = cell % map.width;
    const row = (cell - column) / map.width;
    if (!visible(frame, column, row)) continue;
    for (let piece = 0; piece < intensity; piece++) {
      if (!kept(cell, piece, keep)) continue;
      const phase = unit(cell, piece * 8 + 2) * TAU;
      const wave = Math.sin((time / GLINT_PERIOD_SECONDS) * TAU + phase);
      if (wave <= 0.2) continue;
      const sway = Math.sin(time * 0.5 + phase) * cellPx * 0.08;
      ctx.globalAlpha = wave * wave * GLINT_ALPHA;
      ctx.fillRect(
        (column + unit(cell, piece * 8) * 0.65) * cellPx + sway,
        (row + unit(cell, piece * 8 + 1)) * cellPx,
        length,
        thick,
      );
    }
  }
}

function drawMist(
  ctx: DrawContext,
  layer: AmbienceLayer,
  map: GridMap,
  frame: Frame,
  time: number,
) {
  const { cellPx } = frame;
  const { cells, intensity } = layer;
  const keep = keepOf(AMBIENCE_CAPS.mist, cells.length, 1);
  const radius = cellPx * Math.min(MIST_MAX_RADIUS, 1.26 / Math.sqrt(keep / 1024));
  ctx.globalAlpha = MIST_ALPHAS[intensity] as number;
  for (let at = 0; at < cells.length; at++) {
    const cell = cells[at] as number;
    if (!kept(cell, 0, keep)) continue;
    const column = cell % map.width;
    const row = (cell - column) / map.width;
    if (!visible(frame, column, row)) continue;
    const angle = (time / MIST_DRIFT_SECONDS) * TAU + unit(cell, 2) * TAU;
    const x = (column + 0.5 + Math.sin(angle) * 0.45) * cellPx;
    const y = (row + 0.5 + Math.cos(angle * 0.8) * 0.3) * cellPx;
    const fade = ctx.createRadialGradient(x, y, 0, x, y, radius);
    for (const [stop, color] of MIST_FADE) fade.addColorStop(stop, color);
    ctx.fillStyle = fade;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fill();
  }
}

function drawRain(
  ctx: DrawContext,
  layer: AmbienceLayer,
  map: GridMap,
  frame: Frame,
  time: number,
) {
  const { cellPx } = frame;
  const { cells, intensity } = layer;
  const keep = keepOf(AMBIENCE_CAPS.rain, cells.length, intensity);
  const speed = RAIN_SPEEDS[intensity] as number;
  const streak = cellPx * 0.32;
  ctx.strokeStyle = RAIN_COLOR;
  ctx.lineWidth = Math.max(1, cellPx * 0.025);
  ctx.globalAlpha = RAIN_ALPHA;
  ctx.beginPath();
  for (let at = 0; at < cells.length; at++) {
    const cell = cells[at] as number;
    const column = cell % map.width;
    const row = (cell - column) / map.width;
    if (!visible(frame, column, row)) continue;
    for (let piece = 0; piece < intensity; piece++) {
      if (!kept(cell, piece, keep)) continue;
      const fall = fract(
        time * speed * (0.85 + unit(cell, piece * 8 + 3) * 0.3) + unit(cell, piece * 8 + 2),
      );
      const x = (column + 0.1 + unit(cell, piece * 8) * 0.7) * cellPx;
      const y = (row + fall * 0.85) * cellPx;
      ctx.moveTo(x, y);
      ctx.lineTo(x - streak * 0.18, y + streak);
    }
  }
  ctx.stroke();
}

function isLit(map: GridMap, column: number, row: number): boolean {
  for (let at = 0; at < map.lights.length; at++) {
    const light = map.lights[at] as GridMap['lights'][number];
    const reach = (light.brightFeet + light.dimFeet) / map.cellFeet;
    if (Math.hypot(light.x - column, light.y - row) <= reach) return true;
  }
  return false;
}

function drawDust(
  ctx: DrawContext,
  layer: AmbienceLayer,
  map: GridMap,
  frame: Frame,
  time: number,
) {
  const { cellPx } = frame;
  const { cells, intensity } = layer;
  const keep = keepOf(AMBIENCE_CAPS.dust, cells.length, intensity);
  const size = Math.max(1.5, cellPx * 0.04);
  ctx.fillStyle = DUST_COLOR;
  for (let at = 0; at < cells.length; at++) {
    const cell = cells[at] as number;
    const column = cell % map.width;
    const row = (cell - column) / map.width;
    if (!visible(frame, column, row)) continue;
    const base = isLit(map, column, row) ? DUST_LIT_ALPHA : DUST_UNLIT_ALPHA;
    for (let piece = 0; piece < intensity; piece++) {
      if (!kept(cell, piece, keep)) continue;
      const phase = unit(cell, piece * 8 + 2) * TAU;
      const twinkle = 0.5 + 0.5 * Math.sin(time * 0.9 + phase);
      ctx.globalAlpha = base * (0.25 + 0.75 * twinkle);
      ctx.fillRect(
        (column +
          DUST_DRIFT +
          unit(cell, piece * 8) * DUST_SPREAD +
          Math.sin(time * 0.8 + phase) * DUST_DRIFT) *
          cellPx,
        (row +
          DUST_DRIFT +
          unit(cell, piece * 8 + 1) * DUST_SPREAD +
          Math.cos(time * 0.6 + phase) * DUST_DRIFT) *
          cellPx,
        size,
        size,
      );
    }
  }
}

const DRAWERS = { water: drawWater, mist: drawMist, rain: drawRain, dust: drawDust } as const;

/**
 * The ambience of the map over the still layers, `time` seconds in. Every position and brightness is a
 * function of the cell and the time, so a frame can be drawn on its own; the loops allocate nothing but
 * a gradient for each wisp of mist, and each layer draws at most `AMBIENCE_CAPS` pieces. The context is
 * in map pixels (the caller has moved and scaled it), and only the cells in the window of the frame are
 * visited. Never calling this leaves the still picture as it is.
 */
export function drawAmbience(ctx: DrawContext, map: GridMap, frame: Frame, time: number): void {
  ctx.save();
  for (const layer of map.ambience) {
    ctx.save();
    clipToCells(ctx, layer, map, frame.cellPx);
    DRAWERS[layer.kind](ctx, layer, map, frame, time);
    ctx.restore();
  }
  ctx.restore();
}

const blocks = new WeakMap<AmbienceLayer, { width: number; rects: CellRect[] }>();

/** The blocks of a layer's cells, worked out once per layer and map width. */
function blocksOf(layer: AmbienceLayer, width: number, height: number): CellRect[] {
  const known = blocks.get(layer);
  if (known?.width === width) return known.rects;
  const mask = new Uint8Array(width * height);
  for (const cell of layer.cells) mask[cell] = 1;
  const rects = cellRects(mask, width);
  blocks.set(layer, { width, rects });
  return rects;
}

/** Keeps what a layer draws, mist that drifts past its cell or rain that falls below it, inside its own cells, so that it never spills over a wall. */
function clipToCells(ctx: DrawContext, layer: AmbienceLayer, map: GridMap, cellPx: number) {
  ctx.beginPath();
  for (const { x, y, width, height } of blocksOf(layer, map.width, map.height)) {
    ctx.rect(x * cellPx, y * cellPx, width * cellPx, height * cellPx);
  }
  ctx.clip();
}

const GUIDE_COLORS = {
  water: '#3f8fe8',
  mist: '#9fb0bc',
  rain: '#6a7fd6',
  dust: '#d9a93a',
} as const;

/** While the ambience tool is in hand, tints the cells of each layer, stronger for stronger layers, so that the painted zones show even when nothing moves. */
export function drawAmbienceGuide(ctx: DrawContext, map: GridMap, frame: Frame): void {
  const { cellPx } = frame;
  ctx.save();
  for (const layer of map.ambience) {
    ctx.fillStyle = GUIDE_COLORS[layer.kind];
    ctx.globalAlpha = 0.1 + layer.intensity * 0.06;
    for (const cell of layer.cells) {
      const column = cell % map.width;
      const row = (cell - column) / map.width;
      if (visible(frame, column, row)) {
        ctx.fillRect(column * cellPx, row * cellPx, cellPx, cellPx);
      }
    }
  }
  ctx.restore();
}
