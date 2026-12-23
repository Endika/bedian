import type { Window } from '../../application/board/editor/viewport';
import { flicker, STEADY, seedOf } from '../../application/board/flicker';
import type { Cell } from '../../domain/board/edges';
import type { GridMap, Light } from '../../domain/board/GridMap';
import { lightCell } from '../../domain/board/lights';
import {
  BORDER_DASH,
  circle,
  DIM_ALPHA,
  type DrawContext,
  type Frame,
  FULL,
  type Palette,
  withAlpha,
} from './drawContext';
import type { CellRect } from './glowReach';

/** Whether the circle of a light, `reach` cells from the middle of its cell, touches the cells in view. */
const reaches = (at: Cell, reach: number, range: Window): boolean =>
  at.x + 0.5 + reach > range.column0 &&
  at.x + 0.5 - reach < range.column1 &&
  at.y + 0.5 + reach > range.row0 &&
  at.y + 0.5 - reach < range.row1;

/** How strong a glow is at its middle; dark ground takes less, since it is added as light. */
const GLOW_CORE = { light: 0.42, dark: 0.26 } as const;

/**
 * The most the glows add up to where they overlap. The renderer lays the buffer of glows at this
 * alpha, so each one is drawn that much stronger in it: one light looks as strong as before, and many
 * together saturate instead of burning out.
 */
export const GLOW_CAP = 0.75;

const smoothstep = (t: number): number => t * t * (3 - 2 * t);

/** Where the light keeps at the bright radius, as a share of its middle; past it, it fades to nothing. */
const AT_BRIGHT = 0.65;

/** The stops of a glow, from its middle (0) to its outer edge (1), when the bright part ends at `bright`. */
export function glowStops(bright: number): [number, number][] {
  const fade = (share: number) => AT_BRIGHT * (1 - smoothstep(share));
  const past = (share: number) => bright + (1 - bright) * share;
  return [
    [0, 1],
    [bright, AT_BRIGHT],
    [past(1 / 3), fade(1 / 3)],
    [past(2 / 3), fade(2 / 3)],
    [1, 0],
  ];
}

export type GlowOptions = {
  /** Seconds, for the flicker; null keeps every light steady. */
  time: number | null;
  dark: boolean;
  /** How each glow is laid over what is under it. */
  blend: GlobalCompositeOperation;
  /** How much stronger to draw each glow, for a buffer that is laid at `GLOW_CAP`. */
  gain: number;
  /** The cells each light reaches: the glow is cut to them, so a wall stops it and a window lets it through. */
  reach: (light: Light) => readonly CellRect[];
};

/**
 * The light of each lamp as a real glow: a radial gradient in its colour, full in the bright radius and
 * easing out (smoothstep) to nothing at the dim one, clipped to the cells the light reaches. A light that flickers moves
 * within ±5 % while `time` runs. The renderer draws them into a buffer ('screen', so overlaps saturate)
 * and lays the buffer over the map as light on the dark ground ('screen') or as a wash on the
 * parchment ('multiply').
 */
export function drawGlows(
  ctx: DrawContext,
  map: GridMap,
  frame: Frame,
  { time, dark, blend, gain, reach }: GlowOptions,
) {
  if (map.lights.length === 0) return;
  const { cellPx, range } = frame;
  ctx.save();
  ctx.globalCompositeOperation = blend;
  const core = (dark ? GLOW_CORE.dark : GLOW_CORE.light) * gain;
  for (const light of map.lights) {
    const bright = (light.brightFeet / map.cellFeet) * cellPx;
    const outer = ((light.brightFeet + light.dimFeet) / map.cellFeet) * cellPx;
    const at = lightCell(map, light);
    if (outer <= 0 || !reaches(at, (outer * 1.05) / cellPx, range)) continue;
    const lit = reach(light);
    if (lit.length === 0) continue;
    const glow = time === null ? STEADY : flicker(light.flicker, seedOf(light.id), time);
    const radius = outer * glow.radius;
    const cx = (at.x + 0.5) * cellPx;
    const cy = (at.y + 0.5) * cellPx;
    const strength = Math.min(1, core * glow.intensity);
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    for (const [offset, share] of glowStops(bright / outer)) {
      gradient.addColorStop(offset, withAlpha(light.color, strength * share));
    }
    ctx.fillStyle = gradient as CanvasGradient;
    ctx.save();
    ctx.beginPath();
    for (const cell of lit) {
      ctx.rect(cell.x * cellPx, cell.y * cellPx, cell.width * cellPx, cell.height * cellPx);
    }
    ctx.clip();
    circle(ctx, cx, cy, radius);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** The two radii of the selected light, in gold: bright solid, dim dashed. */
export function drawLightRings(
  ctx: DrawContext,
  map: GridMap,
  frame: Frame,
  palette: Palette,
  selection: { type: string; id: string } | null,
) {
  if (selection?.type !== 'light') return;
  const light = map.lights.find((l) => l.id === selection.id);
  if (light) lightRings(ctx, map, light, frame.cellPx, palette);
}

function lightRings(
  ctx: DrawContext,
  map: GridMap,
  light: Light,
  cellPx: number,
  palette: Palette,
) {
  const at = lightCell(map, light);
  const cx = (at.x + 0.5) * cellPx;
  const cy = (at.y + 0.5) * cellPx;
  const bright = (light.brightFeet / map.cellFeet) * cellPx;
  const outer = ((light.brightFeet + light.dimFeet) / map.cellFeet) * cellPx;
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 1.5;
  if (light.dimFeet > 0) {
    ctx.setLineDash(BORDER_DASH);
    circle(ctx, cx, cy, outer);
    ctx.stroke();
  }
  if (light.brightFeet > 0) {
    ctx.setLineDash([]);
    circle(ctx, cx, cy, bright);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

/** What a light looks like on the map, from how it was set: a candle, a torch, a lantern or magic. */
export type LightGlyph = 'candle' | 'torch' | 'lantern' | 'magic';

export function glyphOf(light: Light): LightGlyph {
  if (light.flicker === 'magic') return 'magic';
  if (light.flicker === 'none') return 'lantern';
  return light.brightFeet <= 5 ? 'candle' : 'torch';
}

/** A flame: a drop pointing up, `r` from its middle. */
function flame(ctx: DrawContext, cx: number, cy: number, r: number) {
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.9, cy + r * 0.1, cx, cy + r * 0.75);
  ctx.quadraticCurveTo(cx - r * 0.9, cy + r * 0.1, cx, cy - r);
  ctx.closePath();
}

/** The shape of a glyph, added to the current path, `r` being the radius of its badge. */
function glyphPath(ctx: DrawContext, glyph: LightGlyph, cx: number, cy: number, r: number) {
  if (glyph === 'magic') {
    const inner = r * 0.28;
    for (let n = 0; n < 8; n++) {
      const reach = n % 2 === 0 ? r * 0.72 : inner;
      const angle = (n * FULL) / 8 - Math.PI / 2;
      const x = cx + Math.cos(angle) * reach;
      const y = cy + Math.sin(angle) * reach;
      if (n === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  } else if (glyph === 'lantern') {
    const w = r * 0.42;
    ctx.rect(cx - w, cy - r * 0.38, w * 2, r * 0.82);
    ctx.moveTo(cx - w * 0.6, cy - r * 0.38);
    ctx.lineTo(cx, cy - r * 0.65);
    ctx.lineTo(cx + w * 0.6, cy - r * 0.38);
  } else if (glyph === 'candle') {
    ctx.rect(cx - r * 0.2, cy, r * 0.4, r * 0.6);
    flame(ctx, cx, cy - r * 0.32, r * 0.34);
  } else {
    flame(ctx, cx, cy - r * 0.08, r * 0.62);
  }
}

/**
 * Each light's mark: a dark badge edged in gold, with a glyph in the light's colour for what it
 * is (a candle, a torch, a lantern or a spark of magic). With `dim`, while the walls are being drawn,
 * they step back.
 */
export function drawLightGlyphs(
  ctx: DrawContext,
  map: GridMap,
  frame: Frame,
  palette: Palette,
  dim = false,
) {
  const { cellPx, range } = frame;
  const r = Math.max(7, Math.min(cellPx * 0.3, 14));
  ctx.save();
  ctx.globalAlpha = dim ? DIM_ALPHA : 1;
  ctx.lineJoin = 'round';
  for (const light of map.lights) {
    const at = lightCell(map, light);
    if (at.x < range.column0 || at.x >= range.column1) continue;
    if (at.y < range.row0 || at.y >= range.row1) continue;
    const cx = (at.x + 0.5) * cellPx;
    const cy = (at.y + 0.5) * cellPx;
    circle(ctx, cx, cy, r);
    ctx.fillStyle = palette.tokenBody;
    ctx.fill();
    ctx.strokeStyle = palette.gold;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    glyphPath(ctx, glyphOf(light), cx, cy, r);
    ctx.fillStyle = light.color;
    ctx.strokeStyle = light.color;
    ctx.lineWidth = 1.25;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
