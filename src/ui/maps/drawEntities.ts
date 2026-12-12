import { ZONE_KIND_LETTERS } from '../../application/board/editor/entities';
import type { Cell } from '../../domain/board/edges';
import type { GridMap, MapToken, TokenSide, Zone, ZoneKind } from '../../domain/board/GridMap';
import { lightCell } from '../../domain/board/lights';
import type { DrawContext, Palette, View } from './drawMap';

/** The cells of the map in view, as half-open ranges of columns and rows. */
export type Window = { column0: number; column1: number; row0: number; row1: number };

const FULL = Math.PI * 2;
const ZONE_FILL_ALPHA = 0.28;
/** A hidden token's fill lets the terrain through, no more than this much: its letter stays 3:1 on it. */
const HIDDEN_FILL_ALPHA = 0.75;
const LIGHT_AREA_ALPHA = 0.16;
const TOKEN_INSET = 3;
const BORDER_DASH = [5, 3];
/** The zone name is only written when a cell is big enough to hold a few letters. */
const NAME_MIN_CELL = 40;
/** The marks of a zone are ink over a halo of paper this wide, which holds them apart from any terrain. */
const MARK_HALO = 3.5;
const MARK_WIDTH = 1.5;

const ZONE_COLOURS: Readonly<Record<ZoneKind, keyof Palette>> = {
  trap: 'zoneTrap',
  secret: 'zoneSecret',
  trigger: 'zoneTrigger',
  area: 'zoneArea',
};

const SIDE_COLOURS: Readonly<Record<TokenSide, keyof Palette>> = {
  party: 'sideParty',
  foe: 'sideFoe',
  neutral: 'sideNeutral',
  ambient: 'sideAmbient',
};

const line = (ctx: DrawContext, x1: number, y1: number, x2: number, y2: number) => {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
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
function outlinePath(ctx: DrawContext, zone: Zone, map: GridMap, cellPx: number, range: Window) {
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

/** Text with a halo of the paper colour around it, so that it reads on any tint. */
function label(ctx: DrawContext, text: string, x: number, y: number, palette: Palette) {
  ctx.strokeStyle = palette.paper;
  ctx.lineWidth = 3;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = palette.ink;
  ctx.fillText(text, x, y);
}

/** Below this a letter is a smudge and the labels are left out. */
const LABEL_MIN_CELL = 16;
const LABEL_FONT_MAX = 13;

const labelFont = (cellPx: number): number => Math.max(10, Math.min(LABEL_FONT_MAX, cellPx / 3));

/** What a zone's label says over `run` cells of `cellPx`: the letter of its kind, and its name cut to what fits when the cells are big enough. */
function labelText(zone: Zone, cellPx: number, run: number): string {
  const letter = ZONE_KIND_LETTERS[zone.kind];
  if (cellPx < NAME_MIN_CELL) return letter;
  const room = Math.floor((run * cellPx - 6) / (labelFont(cellPx) * 0.6)) - 2;
  const name = [...zone.name];
  if (name.length <= room) return `${letter} ${zone.name}`;
  return room < 3 ? letter : `${letter} ${name.slice(0, room - 1).join('')}…`;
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
 * Every zone as a tint, a mark per kind and a dashed outline, both in ink over a halo of paper so that
 * they read on every terrain, and one label (letter and name, as much of it as fits) on its first cell that
 * nothing else stands on and that no other label has taken.
 */
export function drawZones(
  ctx: DrawContext,
  map: GridMap,
  view: View,
  palette: Palette,
  range: Window,
) {
  const { cellPx, selection } = view;
  const taken: number[] = [];
  for (const zone of map.zones) {
    ctx.fillStyle = palette[ZONE_COLOURS[zone.kind]];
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

    const picked = selection?.type === 'zone' && selection.id === zone.id;
    ctx.beginPath();
    outlinePath(ctx, zone, map, cellPx, range);
    ctx.strokeStyle = palette.paper;
    ctx.lineWidth = picked ? 7 : 4.5;
    ctx.stroke();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = picked ? 4.5 : 2;
    ctx.setLineDash(picked ? [] : BORDER_DASH);
    ctx.stroke();
    if (picked) {
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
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
    ctx.font = `700 ${labelFont(cellPx)}px sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    label(ctx, labelText(zone, cellPx, run), x * cellPx + 3, y * cellPx + 3, palette);
  }
}

/** Whether the circle of a light, `reach` cells from the middle of its cell, touches the cells in view. */
const reaches = (at: Cell, reach: number, range: Window): boolean =>
  at.x + 0.5 + reach > range.column0 &&
  at.x + 0.5 - reach < range.column1 &&
  at.y + 0.5 + reach > range.row0 &&
  at.y + 0.5 - reach < range.row1;

function circle(ctx: DrawContext, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, FULL);
}

/** The reach of each light: a tinted disc out to the dim radius with a solid ring at the bright one and a dashed one at the dim one. */
export function drawLightAreas(
  ctx: DrawContext,
  map: GridMap,
  { cellPx }: View,
  palette: Palette,
  range: Window,
) {
  for (const light of map.lights) {
    const bright = (light.brightFeet / map.cellFeet) * cellPx;
    const outer = ((light.brightFeet + light.dimFeet) / map.cellFeet) * cellPx;
    const at = lightCell(map, light);
    if (!reaches(at, outer / cellPx, range)) continue;
    const cx = (at.x + 0.5) * cellPx;
    const cy = (at.y + 0.5) * cellPx;
    ctx.fillStyle = light.color;
    ctx.globalAlpha = LIGHT_AREA_ALPHA;
    circle(ctx, cx, cy, outer);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = palette.ink;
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
  }
  ctx.setLineDash([]);
}

function ray(ctx: DrawContext, cx: number, cy: number, angle: number, from: number, to: number) {
  line(
    ctx,
    cx + Math.cos(angle) * from,
    cy + Math.sin(angle) * from,
    cx + Math.cos(angle) * to,
    cy + Math.sin(angle) * to,
  );
}

/** Each light's mark: a disc in its colour with eight rays, ringed in accent when it is the selection. */
export function drawLightGlyphs(
  ctx: DrawContext,
  map: GridMap,
  { cellPx, selection }: View,
  palette: Palette,
  range: Window,
) {
  for (const light of map.lights) {
    const at = lightCell(map, light);
    if (at.x < range.column0 || at.x >= range.column1) continue;
    if (at.y < range.row0 || at.y >= range.row1) continue;
    const cx = (at.x + 0.5) * cellPx;
    const cy = (at.y + 0.5) * cellPx;
    const core = cellPx * 0.16;
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 2;
    for (let n = 0; n < 8; n++) ray(ctx, cx, cy, (n * FULL) / 8, core + 2, core + cellPx * 0.14);
    circle(ctx, cx, cy, core);
    ctx.fillStyle = light.color;
    ctx.fill();
    ctx.stroke();
    if (selection?.type === 'light' && selection.id === light.id) {
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 3;
      circle(ctx, cx, cy, cellPx * 0.42);
      ctx.stroke();
    }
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
    line(ctx, cx - r, cy + r * 0.8, cx + r, cy - r * 0.8);
  }
}

function drawToken(ctx: DrawContext, token: MapToken, view: View, palette: Palette) {
  const { cellPx, selection } = view;
  const span = token.size * cellPx;
  const left = token.x * cellPx;
  const top = token.y * cellPx;
  const cx = left + span / 2;
  const cy = top + span / 2;
  const radius = span / 2 - TOKEN_INSET;
  const marker = Math.max(4, Math.min(cellPx * 0.2, 9));

  ctx.fillStyle = palette[SIDE_COLOURS[token.side]];
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 2;
  ctx.setLineDash(token.side === 'ambient' ? BORDER_DASH : []);
  circle(ctx, cx, cy, radius);
  ctx.globalAlpha = token.hidden ? HIDDEN_FILL_ALPHA : 1;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = palette.paper;
  ctx.font = `700 ${Math.round(Math.min(radius * 1.1, 28))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(([...token.label][0] as string).toUpperCase(), cx, cy);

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
  if (selection?.type === 'token' && selection.id === token.id) {
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(left + 1, top + 1, span - 2, span - 2);
    ctx.strokeStyle = palette.paper;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(left + 4, top + 4, span - 8, span - 8);
  }
}

/** The tokens in view: discs the size of their space with the initial, a marker of the side by shape, translucent and crossed out when hidden. */
export function drawTokens(
  ctx: DrawContext,
  map: GridMap,
  view: View,
  palette: Palette,
  range: Window,
) {
  for (const token of map.tokens) {
    const outside =
      token.x >= range.column1 ||
      token.x + token.size <= range.column0 ||
      token.y >= range.row1 ||
      token.y + token.size <= range.row0;
    if (!outside) drawToken(ctx, token, view, palette);
  }
}
