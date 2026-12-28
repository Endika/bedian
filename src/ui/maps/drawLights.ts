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

/** `reach` is in cells from the middle of the light's cell. */
const reaches = (at: Cell, reach: number, range: Window): boolean =>
  at.x + 0.5 + reach > range.column0 &&
  at.x + 0.5 - reach < range.column1 &&
  at.y + 0.5 + reach > range.row0 &&
  at.y + 0.5 - reach < range.row1;

/** Dark ground takes less, since the glow is added as light. */
const GLOW_CORE = { light: 0.42, dark: 0.26 } as const;

/** Glows are drawn stronger and laid at this alpha, so overlaps saturate instead of burning out. */
export const GLOW_CAP = 0.75;

const smoothstep = (t: number): number => t * t * (3 - 2 * t);

/** Share of the middle strength kept at the bright radius. */
const AT_BRIGHT = 0.65;

/** From middle (0) to edge (1); the bright part ends at `bright`. */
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
  /** Seconds, for the flicker; null keeps lights steady. */
  time: number | null;
  dark: boolean;
  blend: GlobalCompositeOperation;
  /** Makes up for the buffer being laid at `GLOW_CAP`. */
  gain: number;
  /** Glows are cut to these cells, so a wall stops them and a window lets them through. */
  reach: (light: Light) => readonly CellRect[];
};

/**
 * Glows are full to the bright radius and fade to nothing at the dim one. A flicker stays within ±5 %.
 * The renderer draws them into a buffer with 'screen' and lays it over the map ('screen' on dark, 'multiply' on parchment).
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

/** Bright solid, dim dashed. */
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

export type LightGlyph = 'candle' | 'torch' | 'lantern' | 'magic';

export function glyphOf(light: Light): LightGlyph {
  if (light.flicker === 'magic') return 'magic';
  if (light.flicker === 'none') return 'lantern';
  return light.brightFeet <= 5 ? 'candle' : 'torch';
}

function flame(ctx: DrawContext, cx: number, cy: number, r: number) {
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.9, cy + r * 0.1, cx, cy + r * 0.75);
  ctx.quadraticCurveTo(cx - r * 0.9, cy + r * 0.1, cx, cy - r);
  ctx.closePath();
}

/** `r` is the radius of the badge. */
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

const HIDDEN_ALPHA = 0.35;

/** With `dim`, while walls are drawn, they step back. */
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
  ctx.lineJoin = 'round';
  for (const light of map.lights) {
    ctx.globalAlpha = (dim ? DIM_ALPHA : 1) * (light.hidden ? HIDDEN_ALPHA : 1);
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
