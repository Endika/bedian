import { horizontalIndex, verticalIndex } from '../../domain/board/edges';
import type { Edge, GridMap } from '../../domain/board/GridMap';
import {
  type DrawContext,
  doorBadge,
  type Frame,
  type Palette,
  type Segment,
  wallWidth,
} from './drawContext';

const DASH = [6, 4];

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

/** Strokes the path twice, a wide case under a narrow core, so that the line reads on any ground. */
function cased(ctx: DrawContext, width: number, palette: Palette, core: string) {
  ctx.strokeStyle = palette.wallCase;
  ctx.lineWidth = width + 3;
  ctx.stroke();
  ctx.strokeStyle = core;
  ctx.lineWidth = width;
  ctx.stroke();
}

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
export function drawEdges(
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
