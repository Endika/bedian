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

/** A wide case under a narrow core, so the line reads on any ground. */
function cased(ctx: DrawContext, width: number, palette: Palette, core: string) {
  ctx.strokeStyle = palette.wallCase;
  ctx.lineWidth = width + 3;
  ctx.stroke();
  ctx.strokeStyle = core;
  ctx.lineWidth = width;
  ctx.stroke();
}

type DoorEdge = Extract<Edge, { kind: 'door' | 'secretDoor' }>;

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

/** Each kind has its own shape, so they are told apart without colour. With `stubs` false only a door's badge is drawn, without the wall. */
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

/** Walls stay well over 3:1 while stepped back. */
const QUIET_WALLS = 0.72;

/** With `focus` (a wall tool in hand) joints and loose ends get nodes. Without `walls` only the door badges are drawn: a door is always there to click. */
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

/** Every point where an edge ends, turns or branches. */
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
