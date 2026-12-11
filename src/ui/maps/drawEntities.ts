import { ZONE_KIND_LETTERS } from '../../application/board/editor/entities';
import type { Window } from '../../application/board/editor/viewport';
import { flicker, STEADY, seedOf } from '../../application/board/flicker';
import type { Cell } from '../../domain/board/edges';
import type {
  GridMap,
  Light,
  MapToken,
  TokenSide,
  Zone,
  ZoneKind,
} from '../../domain/board/GridMap';
import { lightCell } from '../../domain/board/lights';
import type { DrawContext, Frame, Palette } from './drawMap';

const FULL = Math.PI * 2;
const ZONE_FILL_ALPHA = 0.24;
/** A hidden token's body lets the ground through, no more than this much: its letter stays 3:1 on it. */
const HIDDEN_FILL_ALPHA = 0.75;
const TOKEN_INSET = 3;
const BORDER_DASH = [5, 3];
/** The zone name is only written when a cell is big enough to hold a few letters. */
const NAME_MIN_CELL = 40;
/** The marks of a zone are ink over a halo of paper this wide, which holds them apart from any terrain. */
const MARK_HALO = 3.5;
const MARK_WIDTH = 1.5;
/** The display serif of the page, for the initials on the tokens. */
export const TOKEN_FONT = "Cinzel, 'Trajan Pro', serif";
export const LABEL_FONT = "'Atkinson Hyperlegible', system-ui, sans-serif";

export const ZONE_COLOURS: Readonly<Record<ZoneKind, keyof Palette>> = {
  trap: 'zoneTrap',
  secret: 'zoneSecret',
  trigger: 'zoneTrigger',
  area: 'zoneArea',
};

export const SIDE_COLOURS: Readonly<Record<TokenSide, keyof Palette>> = {
  party: 'sideParty',
  foe: 'sideFoe',
  neutral: 'sideNeutral',
  ambient: 'sideAmbient',
};

/** The first position in the sorted `cells` that is not before `value`. */
function lowerBound(cells: readonly number[], value: number): number {
  let low = 0;
  let high = cells.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((cells[middle] as number) < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

const hasCell = (cells: readonly number[], value: number): boolean =>
  value >= 0 && cells[lowerBound(cells, value)] === value;

/** Calls `visit` for each cell of a zone inside the window, in order; the cells are sorted, so the rows above and below are skipped without looking. */
function eachVisible(
  cells: readonly number[],
  width: number,
  range: Window,
  visit: (x: number, y: number) => void,
) {
  const end = range.row1 * width;
  for (let at = lowerBound(cells, range.row0 * width); at < cells.length; at++) {
    const index = cells[at] as number;
    if (index >= end) return;
    const x = index % width;
    if (x >= range.column0 && x < range.column1) visit(x, (index - x) / width);
  }
}

/** Adds the mark of a zone kind inside one cell to the current path: slashes, bars or the dots as small squares. An area has none. */
function patternPath(
  ctx: DrawContext,
  kind: Exclude<ZoneKind, 'area'>,
  x: number,
  y: number,
  size: number,
) {
  if (kind === 'trap') {
    for (const share of [0.33, 0.66]) {
      ctx.moveTo(x + size * share, y + size);
      ctx.lineTo(x + size, y + size * share);
      ctx.moveTo(x, y + size * (1 - share));
      ctx.lineTo(x + size * (1 - share), y);
    }
  } else if (kind === 'secret') {
    const dot = Math.max(2, size / 14);
    for (const fx of [0.3, 0.7]) {
      for (const fy of [0.3, 0.7])
        ctx.rect(x + size * fx - dot / 2, y + size * fy - dot / 2, dot, dot);
    }
  } else {
    for (const share of [0.33, 0.66]) {
      ctx.moveTo(x + size * share, y);
      ctx.lineTo(x + size * share, y + size);
    }
  }
}

/** The sides of the zone's cells that have no cell of the zone beyond them, as one path. */
export function outlinePath(
  ctx: DrawContext,
  zone: Zone,
  map: GridMap,
  cellPx: number,
  range: Window,
) {
  const { width, height } = map;
  const { cells } = zone;
  const segment = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  };
  eachVisible(cells, width, range, (x, y) => {
    const index = y * width + x;
    const left = x * cellPx;
    const top = y * cellPx;
    if (x === 0 || !hasCell(cells, index - 1)) segment(left, top, left, top + cellPx);
    if (x === width - 1 || !hasCell(cells, index + 1)) {
      segment(left + cellPx, top, left + cellPx, top + cellPx);
    }
    if (y === 0 || !hasCell(cells, index - width)) segment(left, top, left + cellPx, top);
    if (y === height - 1 || !hasCell(cells, index + width)) {
      segment(left, top + cellPx, left + cellPx, top + cellPx);
    }
  });
}

/** A rectangle with rounded corners, added to the current path. */
function roundedRect(
  ctx: DrawContext,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/** Below this a letter is a smudge and the labels are left out. */
const LABEL_MIN_CELL = 16;
const LABEL_FONT_MAX = 13;
const CHIP_PAD = 4;

const labelFont = (cellPx: number): number => Math.max(10, Math.min(LABEL_FONT_MAX, cellPx / 3));

/** What a zone's label says over `run` cells of `cellPx`: the letter of its kind, and its name cut to what fits when the cells are big enough. */
function labelText(zone: Zone, cellPx: number, run: number): string {
  const letter = ZONE_KIND_LETTERS[zone.kind];
  if (cellPx < NAME_MIN_CELL) return letter;
  const room = Math.floor((run * cellPx - 6 - 2 * CHIP_PAD) / (labelFont(cellPx) * 0.6)) - 2;
  const name = [...zone.name];
  if (name.length <= room) return `${letter} ${zone.name}`;
  return room < 3 ? letter : `${letter} ${name.slice(0, room - 1).join('')}…`;
}

/** The label of a zone: a chip of paper edged in the zone's colour, with the text in ink. */
function chip(
  ctx: DrawContext,
  text: string,
  x: number,
  y: number,
  size: number,
  edge: string,
  palette: Palette,
) {
  const width = ctx.measureText(text).width + 2 * CHIP_PAD;
  const height = size + CHIP_PAD;
  ctx.beginPath();
  roundedRect(ctx, x, y, width, height, height / 2);
  ctx.fillStyle = palette.chip;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = palette.ink;
  ctx.fillText(text, x + CHIP_PAD, y + CHIP_PAD / 2 + 1);
}

/** Whether a token or a light stands on the cell. */
const crowded = (map: GridMap, index: number): boolean => {
  const x = index % map.width;
  const y = (index - x) / map.width;
  return (
    map.tokens.some((t) => x >= t.x && x < t.x + t.size && y >= t.y && y < t.y + t.size) ||
    map.lights.some((light) => {
      const at = lightCell(map, light);
      return at.x === x && at.y === y;
    })
  );
};

/**
 * Every zone as a soft tint, a mark per kind and a dashed outline, both in ink over a halo of paper so
 * that they read on every terrain, and one label chip (letter and name, as much of it as fits) on its
 * first cell that nothing else stands on and that no other label has taken.
 */
export function drawZones(ctx: DrawContext, map: GridMap, frame: Frame, palette: Palette) {
  const { cellPx, range } = frame;
  const taken: number[] = [];
  /** Drawn after every zone, so that a zone over another does not tint the label under it. */
  const labels: (() => void)[] = [];
  for (const zone of map.zones) {
    const colour = palette[ZONE_COLOURS[zone.kind]];
    ctx.fillStyle = colour;
    ctx.beginPath();
    eachVisible(zone.cells, map.width, range, (x, y) =>
      ctx.rect(x * cellPx, y * cellPx, cellPx, cellPx),
    );
    ctx.globalAlpha = ZONE_FILL_ALPHA;
    ctx.fill();
    ctx.globalAlpha = 1;

    const { kind } = zone;
    if (kind !== 'area') {
      ctx.beginPath();
      eachVisible(zone.cells, map.width, range, (x, y) =>
        patternPath(ctx, kind, x * cellPx, y * cellPx, cellPx),
      );
      ctx.strokeStyle = palette.paper;
      ctx.lineWidth = MARK_HALO;
      ctx.stroke();
      ctx.strokeStyle = palette.ink;
      ctx.fillStyle = palette.ink;
      ctx.lineWidth = MARK_WIDTH;
      ctx.stroke();
      if (kind === 'secret') ctx.fill();
    }

    ctx.beginPath();
    outlinePath(ctx, zone, map, cellPx, range);
    ctx.strokeStyle = palette.paper;
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.setLineDash(BORDER_DASH);
    ctx.stroke();
    ctx.setLineDash([]);

    if (cellPx < LABEL_MIN_CELL) continue;
    const free = (index: number) => !taken.includes(index) && !crowded(map, index);
    const spot = zone.cells.find(free);
    if (spot === undefined) continue;
    const x = spot % map.width;
    const y = (spot - x) / map.width;
    let run = 1;
    while (x + run < map.width && hasCell(zone.cells, spot + run) && free(spot + run)) run++;
    for (let n = 0; n < run; n++) taken.push(spot + n);
    if (x < range.column0 || x >= range.column1 || y < range.row0 || y >= range.row1) continue;
    labels.push(() =>
      chip(
        ctx,
        labelText(zone, cellPx, run),
        x * cellPx + 3,
        y * cellPx + 3,
        size,
        colour,
        palette,
      ),
    );
  }
  if (labels.length === 0) return;
  const size = labelFont(cellPx);
  ctx.font = `700 ${size}px ${LABEL_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (const label of labels) label();
}

/** Whether the circle of a light, `reach` cells from the middle of its cell, touches the cells in view. */
const reaches = (at: Cell, reach: number, range: Window): boolean =>
  at.x + 0.5 + reach > range.column0 &&
  at.x + 0.5 - reach < range.column1 &&
  at.y + 0.5 + reach > range.row0 &&
  at.y + 0.5 - reach < range.row1;

export function circle(ctx: DrawContext, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, FULL);
}

/** `#rrggbb` with an alpha, as CSS. */
export function withAlpha(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgb(${value >> 16} ${(value >> 8) & 255} ${value & 255} / ${alpha.toFixed(3)})`;
}

/** How strong a glow is at its middle; dark ground takes more, since it is added as light. */
const GLOW_CORE = { light: 0.42, dark: 0.34 } as const;

export type GlowOptions = {
  /** Seconds, for the flicker; null keeps every light steady. */
  time: number | null;
  dark: boolean;
  /** How each glow is laid over what is under it. */
  blend: GlobalCompositeOperation;
};

/**
 * The light of each lamp as a real glow: a radial gradient in its colour, strong to the bright radius,
 * fading to the dim one and gone past it. A light that flickers moves within ±5 % while `time` runs.
 * The renderer draws them into a small buffer, added together ('lighter'), and lays the buffer over the
 * map as light on the dark table ('screen') or as a wash on the parchment ('multiply').
 */
export function drawGlows(
  ctx: DrawContext,
  map: GridMap,
  frame: Frame,
  { time, dark, blend }: GlowOptions,
) {
  const { cellPx, range } = frame;
  ctx.save();
  ctx.globalCompositeOperation = blend;
  const core = dark ? GLOW_CORE.dark : GLOW_CORE.light;
  for (const light of map.lights) {
    const bright = (light.brightFeet / map.cellFeet) * cellPx;
    const outer = ((light.brightFeet + light.dimFeet) / map.cellFeet) * cellPx;
    const at = lightCell(map, light);
    if (outer <= 0 || !reaches(at, (outer * 1.05) / cellPx, range)) continue;
    const glow = time === null ? STEADY : flicker(light.flicker, seedOf(light.id), time);
    const radius = outer * glow.radius;
    const cx = (at.x + 0.5) * cellPx;
    const cy = (at.y + 0.5) * cellPx;
    const strength = core * glow.intensity;
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    gradient.addColorStop(0, withAlpha(light.color, strength));
    gradient.addColorStop(bright / outer, withAlpha(light.color, strength * 0.7));
    gradient.addColorStop(1, withAlpha(light.color, 0));
    ctx.fillStyle = gradient as CanvasGradient;
    circle(ctx, cx, cy, radius);
    ctx.fill();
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

function ray(ctx: DrawContext, cx: number, cy: number, angle: number, from: number, to: number) {
  ctx.moveTo(cx + Math.cos(angle) * from, cy + Math.sin(angle) * from);
  ctx.lineTo(cx + Math.cos(angle) * to, cy + Math.sin(angle) * to);
}

/** Each light's mark: a disc of its colour with eight rays, in ink over a halo of paper. */
export function drawLightGlyphs(ctx: DrawContext, map: GridMap, frame: Frame, palette: Palette) {
  const { cellPx, range } = frame;
  for (const light of map.lights) {
    const at = lightCell(map, light);
    if (at.x < range.column0 || at.x >= range.column1) continue;
    if (at.y < range.row0 || at.y >= range.row1) continue;
    const cx = (at.x + 0.5) * cellPx;
    const cy = (at.y + 0.5) * cellPx;
    const core = cellPx * 0.16;
    ctx.beginPath();
    for (let n = 0; n < 8; n++) ray(ctx, cx, cy, (n * FULL) / 8, core + 2, core + cellPx * 0.14);
    ctx.strokeStyle = palette.paper;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    circle(ctx, cx, cy, core);
    ctx.fillStyle = light.color;
    ctx.fill();
    ctx.stroke();
  }
}

/** The marker of a side, by shape: a triangle for foes, a square for the neutral, a diamond for ambient, a disc for the party. */
function sideMarker(ctx: DrawContext, side: TokenSide, cx: number, cy: number, r: number) {
  ctx.beginPath();
  if (side === 'party') {
    ctx.arc(cx, cy, r, 0, FULL);
  } else if (side === 'foe') {
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy + r);
    ctx.lineTo(cx - r, cy + r);
    ctx.closePath();
  } else if (side === 'neutral') {
    ctx.moveTo(cx - r, cy - r);
    ctx.lineTo(cx + r, cy - r);
    ctx.lineTo(cx + r, cy + r);
    ctx.lineTo(cx - r, cy + r);
    ctx.closePath();
  } else {
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
}

/** A crossed-out eye: the almond, its pupil and a slash over both. */
function slashedEye(ctx: DrawContext, cx: number, cy: number, r: number, palette: Palette) {
  const strokes: [string, number][] = [
    [palette.paper, 4.5],
    [palette.ink, 2],
  ];
  for (const [colour, width] of strokes) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.quadraticCurveTo(cx, cy - r * 0.95, cx + r, cy);
    ctx.quadraticCurveTo(cx, cy + r * 0.95, cx - r, cy);
    ctx.stroke();
    circle(ctx, cx, cy, r * 0.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r, cy + r * 0.8);
    ctx.lineTo(cx + r, cy - r * 0.8);
    ctx.stroke();
  }
}

/** The ring of the side is this share of the radius, never thinner than 2.5 px. */
/** Past this width the ring of a big creature would read as a target rather than a rim. */
const RING_MAX = 6;
const RING_SHARE = 0.16;

function drawToken(ctx: DrawContext, token: MapToken, cellPx: number, palette: Palette) {
  const span = token.size * cellPx;
  const left = token.x * cellPx;
  const top = token.y * cellPx;
  const cx = left + span / 2;
  const cy = top + span / 2;
  const radius = span / 2 - TOKEN_INSET;
  const ring = Math.min(RING_MAX, Math.max(2.5, radius * RING_SHARE));
  const marker = Math.max(4, Math.min(cellPx * 0.2, 9));
  const side = palette[SIDE_COLOURS[token.side]];

  ctx.save();
  ctx.shadowColor = palette.shadow;
  ctx.shadowBlur = Math.max(3, radius * 0.35);
  ctx.shadowOffsetY = Math.max(1.5, radius * 0.12);
  circle(ctx, cx, cy, radius);
  ctx.fillStyle = palette.tokenBody;
  ctx.globalAlpha = token.hidden ? HIDDEN_FILL_ALPHA : 1;
  ctx.fill();
  ctx.restore();

  ctx.setLineDash(token.side === 'ambient' ? BORDER_DASH : []);
  circle(ctx, cx, cy, radius - ring / 2);
  ctx.strokeStyle = side;
  ctx.lineWidth = ring;
  ctx.stroke();
  ctx.setLineDash([]);
  circle(ctx, cx, cy, radius);
  ctx.strokeStyle = palette.tokenEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = palette.tokenText;
  ctx.font = `600 ${Math.round(Math.min(radius * 1.05, 34))}px ${TOKEN_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(([...token.label][0] as string).toUpperCase(), cx, cy + radius * 0.06);

  ctx.fillStyle = side;
  ctx.strokeStyle = palette.tokenEdge;
  ctx.lineWidth = 1.5;
  sideMarker(
    ctx,
    token.side,
    left + span - TOKEN_INSET - marker,
    top + TOKEN_INSET + marker,
    marker,
  );

  if (token.hidden) {
    slashedEye(
      ctx,
      left + TOKEN_INSET + marker + 2,
      top + span - TOKEN_INSET - marker - 2,
      marker + 1,
      palette,
    );
  }
}

/** The tokens in view: discs the size of their space with a ring of their side, a drop shadow and the initial, a marker of the side by shape, translucent and crossed out when hidden. */
export function drawTokens(ctx: DrawContext, map: GridMap, frame: Frame, palette: Palette) {
  const { range, cellPx } = frame;
  for (const token of map.tokens) {
    const outside =
      token.x >= range.column1 ||
      token.x + token.size <= range.column0 ||
      token.y >= range.row1 ||
      token.y + token.size <= range.row0;
    if (!outside) drawToken(ctx, token, cellPx, palette);
  }
}
