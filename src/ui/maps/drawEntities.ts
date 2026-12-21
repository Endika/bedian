import { faceKey } from '../../application/assets/portraitFace';
import type { Window } from '../../application/board/editor/viewport';
import { flicker, STEADY, seedOf } from '../../application/board/flicker';
import { type Cell, horizontalIndex, verticalIndex } from '../../domain/board/edges';
import type {
  Edge,
  GridMap,
  Light,
  MapToken,
  TokenSide,
  Zone,
  ZoneKind,
} from '../../domain/board/GridMap';
import { lightCell } from '../../domain/board/lights';
import { type DrawContext, doorBadge, type Frame, type Palette, wallWidth } from './drawMap';
import type { CellRect } from './glowReach';

const FULL = Math.PI * 2;
const ZONE_FILL_ALPHA = 0.24;
/** A hidden token's body lets the ground through, no more than this much: its letter stays 3:1 on it. */
const HIDDEN_FILL_ALPHA = 0.75;
const TOKEN_INSET = 3;
/** How much tokens and lights step back while another layer (the walls) is being worked on. */
export const DIM_ALPHA = 0.55;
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

/** Below this a label is a smudge and the labels are left out. */
const LABEL_MIN_CELL = 16;
const LABEL_FONT_MAX = 13;
const CHIP_PAD = 4;
const ICON_GAP = 3;

const labelFont = (cellPx: number): number => Math.max(10, Math.min(LABEL_FONT_MAX, cellPx / 3));

/** The icon of each kind of zone, so that colour is not the only clue: a warning, a keyhole, a bolt, a flag. */
function kindIcon(ctx: DrawContext, kind: ZoneKind, x: number, y: number, s: number) {
  ctx.beginPath();
  if (kind === 'trap') {
    ctx.moveTo(x + s / 2, y);
    ctx.lineTo(x + s, y + s);
    ctx.lineTo(x, y + s);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + s / 2, y + s * 0.38);
    ctx.lineTo(x + s / 2, y + s * 0.66);
    ctx.moveTo(x + s / 2, y + s * 0.82);
    ctx.lineTo(x + s / 2, y + s * 0.84);
    ctx.stroke();
  } else if (kind === 'secret') {
    ctx.arc(x + s / 2, y + s * 0.34, s * 0.26, 0, FULL);
    ctx.moveTo(x + s * 0.4, y + s * 0.5);
    ctx.lineTo(x + s * 0.3, y + s);
    ctx.lineTo(x + s * 0.7, y + s);
    ctx.lineTo(x + s * 0.6, y + s * 0.5);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'trigger') {
    ctx.moveTo(x + s * 0.62, y);
    ctx.lineTo(x + s * 0.18, y + s * 0.58);
    ctx.lineTo(x + s * 0.48, y + s * 0.58);
    ctx.lineTo(x + s * 0.36, y + s);
    ctx.lineTo(x + s * 0.84, y + s * 0.38);
    ctx.lineTo(x + s * 0.54, y + s * 0.38);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.moveTo(x + s * 0.2, y + s);
    ctx.lineTo(x + s * 0.2, y);
    ctx.lineTo(x + s * 0.9, y + s * 0.25);
    ctx.lineTo(x + s * 0.2, y + s * 0.5);
    ctx.stroke();
  }
}

/** The name as much of it as fits in `room` pixels at `size`, cut with an ellipsis; empty when not even three letters do. */
function fitName(name: string, room: number, size: number): string {
  const fits = Math.floor(room / (size * 0.6));
  const letters = [...name];
  if (letters.length <= fits) return name;
  return fits < 3 ? '' : `${letters.slice(0, fits - 1).join('')}…`;
}

/** The label of a zone: a chip of paper edged in the zone's colour, with its icon and `text` in ink. */
function chip(
  ctx: DrawContext,
  kind: ZoneKind,
  text: string,
  x: number,
  y: number,
  size: number,
  edge: string,
  palette: Palette,
) {
  const icon = size * 0.9;
  const words = text ? ICON_GAP + ctx.measureText(text).width : 0;
  const width = icon + words + 2 * CHIP_PAD;
  const height = size + CHIP_PAD;
  ctx.beginPath();
  roundedRect(ctx, x, y, width, height, height / 2);
  ctx.fillStyle = palette.chip;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = palette.ink;
  ctx.fillStyle = palette.ink;
  ctx.lineWidth = 1.25;
  kindIcon(ctx, kind, x + CHIP_PAD, y + (height - icon) / 2, icon);
  if (text) ctx.fillText(text, x + CHIP_PAD + icon + ICON_GAP, y + CHIP_PAD / 2 + 1);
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

const edgeKind = (map: GridMap, axis: 'horizontal' | 'vertical', index: number) =>
  (map.edges[axis][index] as Edge).kind;
const isDoor = (kind: string) => kind === 'door' || kind === 'secretDoor';

/** Whether a door sits on the top or the left side of the cell, where its badge would cover a label. */
const doorBeside = (map: GridMap, x: number, y: number): boolean =>
  isDoor(edgeKind(map, 'horizontal', horizontalIndex(map.width, x, y))) ||
  isDoor(edgeKind(map, 'vertical', verticalIndex(map.width, x, y)));

/** Where a zone's label sits: the cell, and how many cells of the zone it may run across to the right. */
export type LabelSpot = { x: number; y: number; run: number };

/** The cells at the corners of the box of a zone (its cells are sorted) that are in it: top left, top right, bottom left, bottom right. */
function cornerCells(zone: Zone, width: number): number[] {
  const xs = zone.cells.map((index) => index % width);
  const top = Math.floor((zone.cells[0] as number) / width);
  const bottom = Math.floor((zone.cells.at(-1) as number) / width);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  return [
    top * width + left,
    top * width + right,
    bottom * width + left,
    bottom * width + right,
  ].filter((index) => hasCell(zone.cells, index));
}

const spotCache = new WeakMap<GridMap, Map<string, LabelSpot>>();

/**
 * Where the label of each zone goes, worked out once per map: the first corner of the zone (then any
 * cell) that no token, light, door or other label is on; failing that, one beside a door, where the chip
 * moves clear of the door's badge. The chip runs to the right over the cells of
 * the zone up to a wall or a door, and keeps clear of a wall on the cell's top or left side.
 */
export function labelSpots(map: GridMap): Map<string, LabelSpot> {
  let spots = spotCache.get(map);
  if (spots) return spots;
  spots = new Map();
  const taken = new Set<number>();
  for (const zone of map.zones) {
    const open = (index: number) => !taken.has(index) && !crowded(map, index);
    const free = (index: number) => {
      const x = index % map.width;
      return open(index) && !doorBeside(map, x, (index - x) / map.width);
    };
    const candidates = [...cornerCells(zone, map.width), ...zone.cells];
    const spot = candidates.find(free) ?? candidates.find(open);
    if (spot === undefined) continue;
    const x = spot % map.width;
    const y = (spot - x) / map.width;
    let run = 1;
    while (
      hasCell(zone.cells, spot + run) &&
      x + run < map.width &&
      free(spot + run) &&
      edgeKind(map, 'vertical', verticalIndex(map.width, x + run, y)) === 'none'
    ) {
      run++;
    }
    for (let n = 0; n < run; n++) taken.add(spot + n);
    spots.set(zone.id, { x, y, run });
  }
  spotCache.set(map, spots);
  return spots;
}

/**
 * A zone's label at its spot: the icon, and its name as far as it fits (`full`: all of it, for the zone
 * under the pointer or picked). Below 40 px cells only the icon is shown, unless `full`.
 */
export function drawZoneLabel(
  ctx: DrawContext,
  map: GridMap,
  zone: Zone,
  spot: LabelSpot,
  cellPx: number,
  palette: Palette,
  full: boolean,
) {
  const inset = (axis: 'horizontal' | 'vertical', index: number) => {
    const kind = edgeKind(map, axis, index);
    if (kind === 'none') return 3;
    return (isDoor(kind) ? doorBadge(cellPx) : wallWidth(cellPx) / 2) + 2;
  };
  const dx = inset('vertical', verticalIndex(map.width, spot.x, spot.y));
  const dy = inset('horizontal', horizontalIndex(map.width, spot.x, spot.y));
  const size = labelFont(cellPx);
  ctx.font = `700 ${size}px ${LABEL_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const room = spot.run * cellPx - dx - 2 * CHIP_PAD - size - ICON_GAP - 3;
  const text = full ? zone.name : cellPx < NAME_MIN_CELL ? '' : fitName(zone.name, room, size);
  chip(
    ctx,
    zone.kind,
    text,
    spot.x * cellPx + dx,
    spot.y * cellPx + dy,
    size,
    palette[ZONE_COLOURS[zone.kind]],
    palette,
  );
}

/**
 * Every zone as a soft tint, a mark per kind and a dashed outline, both in ink over a halo of paper so
 * that they read on every terrain, and a label chip at its spot (see `labelSpots`), drawn after all the
 * zones so that one zone over another does not tint the label under it.
 */
export function drawZones(ctx: DrawContext, map: GridMap, frame: Frame, palette: Palette) {
  const { cellPx, range } = frame;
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
  }
  if (cellPx < LABEL_MIN_CELL) return;
  const spots = labelSpots(map);
  for (const zone of map.zones) {
    const spot = spots.get(zone.id);
    if (!spot) continue;
    const { x, y } = spot;
    if (x < range.column0 || x >= range.column1 || y < range.row0 || y >= range.row1) continue;
    drawZoneLabel(ctx, map, zone, spot, cellPx, palette, false);
  }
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

/** A crossed-out eye: the almond, its pupil and a slash over both, in ink. */
function slashedEye(ctx: DrawContext, cx: number, cy: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(cx - r, cy);
  ctx.quadraticCurveTo(cx, cy - r * 0.95, cx + r, cy);
  ctx.quadraticCurveTo(cx, cy + r * 0.95, cx - r, cy);
  ctx.moveTo(cx + r * 0.3, cy);
  ctx.arc(cx, cy, r * 0.3, 0, FULL);
  ctx.moveTo(cx - r, cy + r * 0.8);
  ctx.lineTo(cx + r, cy - r * 0.8);
  ctx.stroke();
}

/** The ring of the side, the same width at every size and zoom: it is a rim, not a target. */
const RING = 3;
/** The edge outside the ring, light by night, that keeps the token 3:1 off the ground. */
const RIM = 1.5;
/** The initial is never bigger than this share of a cell: about 28 px at 100 %. */
const INITIAL_MAX = 0.875;
/** Creatures of two cells or more stand on a disc this share of their space, inside gold corners that mark the rest. */
const BIG_SHARE = 0.72;

/** Where a badge sits on the ring: at `angle` from the middle, `radius` out. */
const onRing = (cx: number, cy: number, radius: number, angle: number) => ({
  x: cx + Math.cos(angle) * radius,
  y: cy + Math.sin(angle) * radius,
});

/** The four corners of a big creature's space, as short gold brackets just inside it. */
function footprintCorners(
  ctx: DrawContext,
  left: number,
  top: number,
  span: number,
  palette: Palette,
) {
  const inset = 2;
  const arm = Math.min(span * 0.2, 14);
  const near = inset;
  const far = span - inset;
  ctx.beginPath();
  for (const [x, y, dx, dy] of [
    [near, near, 1, 1],
    [far, near, -1, 1],
    [far, far, -1, -1],
    [near, far, 1, -1],
  ] as const) {
    ctx.moveTo(left + x + dx * arm, top + y);
    ctx.lineTo(left + x, top + y);
    ctx.lineTo(left + x, top + y + dy * arm);
  }
  ctx.strokeStyle = palette.wallCase;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** Draws a portrait for a token, when there is one (C15); without, the token shows its initial. */
export type PortraitOf = (token: MapToken) => CanvasImageSource | null;

const NO_PORTRAITS: PortraitOf = () => null;

/** The portraits that have loaded, by the `faceKey` of the token that wears them. */
export type Portraits = ReadonlyMap<string, CanvasImageSource>;

/** The portrait each token wears among those that have loaded; a token whose portrait has not loaded shows its initial. */
export const portraitsFrom =
  (portraits: Portraits): PortraitOf =>
  (token) =>
    portraits.get(faceKey(token) ?? '') ?? null;

function drawToken(
  ctx: DrawContext,
  token: MapToken,
  cellPx: number,
  palette: Palette,
  portrait: CanvasImageSource | null,
) {
  const span = token.size * cellPx;
  const left = token.x * cellPx;
  const top = token.y * cellPx;
  const cx = left + span / 2;
  const cy = top + span / 2;
  const big = token.size > 1;
  const radius = big ? (span / 2) * BIG_SHARE : span / 2 - TOKEN_INSET;
  const badge = Math.max(4, Math.min(cellPx * 0.17, 8));
  const side = palette[SIDE_COLOURS[token.side]];

  if (big) footprintCorners(ctx, left, top, span, palette);

  ctx.save();
  ctx.shadowColor = palette.shadow;
  ctx.shadowBlur = Math.max(3, radius * 0.35);
  ctx.shadowOffsetY = Math.max(1.5, radius * 0.12);
  circle(ctx, cx, cy, radius);
  ctx.fillStyle = palette.tokenBody;
  if (token.hidden) ctx.globalAlpha *= HIDDEN_FILL_ALPHA;
  ctx.fill();
  ctx.restore();

  const face = radius - RIM - RING;
  if (portrait) {
    ctx.save();
    circle(ctx, cx, cy, face);
    ctx.clip();
    ctx.drawImage(portrait, cx - face, cy - face, face * 2, face * 2);
    ctx.restore();
  } else {
    ctx.fillStyle = palette.tokenText;
    ctx.font = `600 ${Math.round(Math.min(face * 1.25, cellPx * INITIAL_MAX))}px ${TOKEN_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(([...token.label][0] as string).toUpperCase(), cx, cy + face * 0.08);
  }

  ctx.setLineDash(token.side === 'ambient' ? BORDER_DASH : []);
  circle(ctx, cx, cy, radius - RIM - RING / 2);
  ctx.strokeStyle = token.borderColor ?? side;
  ctx.lineWidth = RING;
  ctx.stroke();
  ctx.setLineDash([]);
  circle(ctx, cx, cy, radius - RIM / 2);
  ctx.strokeStyle = palette.tokenEdge;
  ctx.lineWidth = RIM;
  ctx.stroke();

  const marker = onRing(cx, cy, radius, -Math.PI / 4);
  ctx.fillStyle = side;
  ctx.strokeStyle = palette.tokenEdge;
  ctx.lineWidth = 1.5;
  sideMarker(ctx, token.side, marker.x, marker.y, badge);

  if (token.hidden) {
    const eye = onRing(cx, cy, radius, Math.PI / 4);
    circle(ctx, eye.x, eye.y, badge + 2);
    ctx.fillStyle = palette.chip;
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.lineWidth = 1.5;
    slashedEye(ctx, eye.x, eye.y, badge * 0.75);
  }
}

/**
 * The tokens in view: discs with a drop shadow, the initial (or, from C15, a portrait), a ring of their
 * side, or of the border colour they carry, inside a rim, and badges on the ring: the side by shape at the top right, a crossed-out eye at
 * the bottom right when hidden. Big creatures stand on a smaller disc inside gold corners that mark
 * their whole space. With `dim`, while the walls are being drawn, they step back.
 */
export function drawTokens(
  ctx: DrawContext,
  map: GridMap,
  frame: Frame,
  palette: Palette,
  dim = false,
  portraitOf: PortraitOf = NO_PORTRAITS,
) {
  const { range, cellPx } = frame;
  ctx.save();
  ctx.globalAlpha = dim ? DIM_ALPHA : 1;
  for (const token of map.tokens) {
    const outside =
      token.x >= range.column1 ||
      token.x + token.size <= range.column0 ||
      token.y >= range.row1 ||
      token.y + token.size <= range.row0;
    if (!outside) drawToken(ctx, token, cellPx, palette, portraitOf(token));
  }
  ctx.restore();
}
