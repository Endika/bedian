import { edgeSegment, runPreview } from '../../application/board/editor/edgePreview';
import type { Selection } from '../../application/board/editor/entities';
import type { ToolId } from '../../application/board/editor/tools';
import type { Cell, EdgeAddress } from '../../domain/board/edges';
import type { GridMap, Light, MapToken, PlacedProp, Zone } from '../../domain/board/GridMap';
import { lightCell } from '../../domain/board/lights';
import { propBox, propsOf } from '../../domain/board/props';
import { circle, type DrawContext, type Frame, type Palette, wallWidth } from './drawContext';
import { drawZoneLabel, labelSpots, outlinePath } from './drawZones';

const HANDLE = 7;
/** The cursor is two rings, so that it shows on the ground and on every terrain: accent outside, paper inside. */
const CURSOR_OUTER = 3;
const CURSOR_INNER = 2;

/** The colour and the dash of a run being drawn, by tool: they differ in both, so they tell apart without colour. */
export const PREVIEW_STYLE: Readonly<
  Record<
    'wall' | 'door' | 'window' | 'secretDoor' | 'eraser',
    { colour: keyof Palette; dash: number[] }
  >
> = {
  wall: { colour: 'previewWall', dash: [] },
  door: { colour: 'previewDoor', dash: [14, 6] },
  window: { colour: 'previewWindow', dash: [2, 5] },
  secretDoor: { colour: 'previewSecret', dash: [10, 4, 2, 4] },
  eraser: { colour: 'previewEraser', dash: [5, 5] },
};

type Box = { x: number; y: number; width: number; height: number };

/** A gold frame with a square handle at each corner, over a halo that keeps it apart from what it frames. */
function framed(ctx: DrawContext, box: Box, palette: Palette) {
  ctx.strokeStyle = palette.wallCase;
  ctx.lineWidth = 4.5;
  ctx.strokeRect(box.x, box.y, box.width, box.height);
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x, box.y, box.width, box.height);
  handles(ctx, box, palette);
}

function handles(ctx: DrawContext, box: Box, palette: Palette) {
  ctx.fillStyle = palette.gold;
  ctx.strokeStyle = palette.tokenEdge;
  ctx.lineWidth = 1.5;
  for (const x of [box.x, box.x + box.width]) {
    for (const y of [box.y, box.y + box.height]) {
      ctx.fillRect(x - HANDLE / 2, y - HANDLE / 2, HANDLE, HANDLE);
      ctx.strokeRect(x - HANDLE / 2, y - HANDLE / 2, HANDLE, HANDLE);
    }
  }
}

/** The box around the cells of a zone. */
function zoneBox(zone: Zone, width: number, cellPx: number): Box {
  const columns = zone.cells.map((index) => index % width);
  const rows = zone.cells.map((index) => Math.floor(index / width));
  const x = Math.min(...columns);
  const y = Math.min(...rows);
  return {
    x: x * cellPx,
    y: y * cellPx,
    width: (Math.max(...columns) - x + 1) * cellPx,
    height: (Math.max(...rows) - y + 1) * cellPx,
  };
}

/** The selection in gold: a zone's own outline, solid, with handles on its box; a token or a light framed with handles. */
function drawSelection(
  ctx: DrawContext,
  map: GridMap,
  selection: Selection,
  frame: Frame,
  palette: Palette,
) {
  const { cellPx } = frame;
  if (selection.type === 'zone') {
    const zone = map.zones.find((z) => z.id === selection.id) as Zone;
    ctx.beginPath();
    outlinePath(ctx, zone, map, cellPx, frame.range);
    ctx.strokeStyle = palette.wallCase;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = palette.gold;
    ctx.lineWidth = 3;
    ctx.stroke();
    handles(ctx, zoneBox(zone, map.width, cellPx), palette);
    return;
  }
  if (selection.type === 'token') {
    const token = map.tokens.find((t) => t.id === selection.id) as MapToken;
    const span = token.size * cellPx;
    framed(ctx, { x: token.x * cellPx, y: token.y * cellPx, width: span, height: span }, palette);
    return;
  }
  if (selection.type === 'prop') {
    const box = propBox(propsOf(map).find((p) => p.id === selection.id) as PlacedProp) as Box;
    framed(
      ctx,
      {
        x: box.x * cellPx,
        y: box.y * cellPx,
        width: box.width * cellPx,
        height: box.height * cellPx,
      },
      palette,
    );
    return;
  }
  const at = lightCell(map, map.lights.find((l) => l.id === selection.id) as Light);
  const inset = cellPx * 0.08;
  framed(
    ctx,
    {
      x: at.x * cellPx + inset,
      y: at.y * cellPx + inset,
      width: cellPx - 2 * inset,
      height: cellPx - 2 * inset,
    },
    palette,
  );
}

function drawCursor(ctx: DrawContext, cursor: Cell, { cellPx }: Frame, palette: Palette) {
  const x = cursor.x * cellPx;
  const y = cursor.y * cellPx;
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = CURSOR_OUTER;
  ctx.strokeRect(x + 2, y + 2, cellPx - 4, cellPx - 4);
  ctx.strokeStyle = palette.paper;
  ctx.lineWidth = CURSOR_INNER;
  ctx.strokeRect(x + 5, y + 5, cellPx - 10, cellPx - 10);
}

/** A node at a grid point: a disc of the colour, edged so it reads on any ground. */
function node(
  ctx: DrawContext,
  x: number,
  y: number,
  radius: number,
  colour: string,
  palette: Palette,
) {
  circle(ctx, x, y, radius);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.strokeStyle = palette.tokenEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

type EdgeTool = keyof typeof PREVIEW_STYLE;

/** The edge a click would take: a wide translucent band in the colour of the tool, with its two nodes. */
function drawHover(
  ctx: DrawContext,
  edge: EdgeAddress,
  tool: EdgeTool,
  map: GridMap,
  { cellPx }: Frame,
  palette: Palette,
) {
  const colour = palette[PREVIEW_STYLE[tool].colour];
  const s = edgeSegment(edge, map.width);
  ctx.beginPath();
  ctx.moveTo(s.x1 * cellPx, s.y1 * cellPx);
  ctx.lineTo(s.x2 * cellPx, s.y2 * cellPx);
  ctx.strokeStyle = colour;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = wallWidth(cellPx) + 8;
  ctx.stroke();
  ctx.globalAlpha = 1;
  const radius = Math.max(3, cellPx * 0.08);
  node(ctx, s.x1 * cellPx, s.y1 * cellPx, radius, colour, palette);
  node(ctx, s.x2 * cellPx, s.y2 * cellPx, radius, colour, palette);
}

/** The run a stroke has taken so far, in the colour and dash of its tool, with a node at each end of it. */
function drawRun(
  ctx: DrawContext,
  run: readonly EdgeAddress[],
  tool: EdgeTool,
  map: GridMap,
  { cellPx }: Frame,
  palette: Palette,
) {
  const { segments, nodes } = runPreview(run, map.width);
  const style = PREVIEW_STYLE[tool];
  const colour = palette[style.colour];
  ctx.beginPath();
  for (const s of segments) {
    ctx.moveTo(s.x1 * cellPx, s.y1 * cellPx);
    ctx.lineTo(s.x2 * cellPx, s.y2 * cellPx);
  }
  ctx.lineCap = 'butt';
  ctx.setLineDash([]);
  ctx.strokeStyle = palette.wallCase;
  ctx.lineWidth = wallWidth(cellPx) + 5;
  ctx.stroke();
  ctx.setLineDash(style.dash);
  ctx.strokeStyle = colour;
  ctx.lineWidth = wallWidth(cellPx) + 1;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  const radius = Math.max(4, cellPx * 0.11);
  for (const point of nodes) node(ctx, point.x * cellPx, point.y * cellPx, radius, colour, palette);
}

/** Where the prop in hand would lie under the pointer, and whether it fits there. */
export type Ghost = { box: Box; fits: boolean };

function drawGhost(ctx: DrawContext, ghost: Ghost, { cellPx }: Frame, palette: Palette) {
  const { box } = ghost;
  const colour = ghost.fits ? palette.accent : palette.zoneTrap;
  ctx.fillStyle = colour;
  ctx.globalAlpha = 0.28;
  ctx.fillRect(box.x * cellPx, box.y * cellPx, box.width * cellPx, box.height * cellPx);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.setLineDash(ghost.fits ? [] : [6, 4]);
  ctx.strokeRect(box.x * cellPx, box.y * cellPx, box.width * cellPx, box.height * cellPx);
  ctx.setLineDash([]);
}

export type Overlay = {
  selection: Selection | null;
  cursor: Cell | null;
  tool: ToolId;
  /** The edge under the pointer that a wall tool would take. */
  hover: EdgeAddress | null;
  /** The edges of the stroke in progress. */
  run: readonly EdgeAddress[];
  /** The zone under the pointer, whose whole name is shown. */
  zone: string | null;
  /** The prop in hand, where the pointer would put it. */
  ghost?: Ghost | null;
};

const isEdgeStyle = (tool: ToolId): tool is EdgeTool => tool in PREVIEW_STYLE;

/** The whole name of a zone over its label, or over its first cell when it has no room for a label. */
function drawFullName(
  ctx: DrawContext,
  map: GridMap,
  id: string,
  { cellPx }: Frame,
  palette: Palette,
) {
  const zone = map.zones.find((z) => z.id === id);
  if (!zone) return;
  const first = zone.cells[0] as number;
  const spot = labelSpots(map).get(id) ?? {
    x: first % map.width,
    y: Math.floor(first / map.width),
    run: 1,
  };
  drawZoneLabel(ctx, map, zone, spot, cellPx, palette, true);
}

/** What sits over the map and changes with every move of the pointer: the selection, the whole name of the zone under the pointer or picked, the run being drawn, the edge under the pointer and the keyboard cursor, last. */
export function drawOverlay(
  ctx: DrawContext,
  map: GridMap,
  frame: Frame,
  palette: Palette,
  overlay: Overlay,
) {
  if (overlay.selection) drawSelection(ctx, map, overlay.selection, frame, palette);
  const named = overlay.zone ?? (overlay.selection?.type === 'zone' ? overlay.selection.id : null);
  if (named) drawFullName(ctx, map, named, frame, palette);
  if (isEdgeStyle(overlay.tool)) {
    if (overlay.run.length > 0) drawRun(ctx, overlay.run, overlay.tool, map, frame, palette);
    else if (overlay.hover) drawHover(ctx, overlay.hover, overlay.tool, map, frame, palette);
  }
  if (overlay.ghost) drawGhost(ctx, overlay.ghost, frame, palette);
  if (overlay.cursor) drawCursor(ctx, overlay.cursor, frame, palette);
}
