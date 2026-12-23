import type { Cell, EdgeAddress } from '../../../domain/board/edges';
import type { GridMap } from '../../../domain/board/GridMap';
import { propsOf } from '../../../domain/board/props';
import {
  isNewZone,
  pickAt,
  pickedMessage,
  type Selection,
  sameSelection,
  selectionName,
} from './entities';
import { drawShape } from './shapes';
import {
  cellsAlong,
  dominantAxis,
  edgesAlong,
  type Layout,
  type Point,
  snapToEdge,
  snapTolerance,
} from './snapToEdge';
import {
  applyToolAt,
  dragsPieces,
  isEdgeTool,
  isEntityTool,
  moveBlockedMessage,
  moveSelection,
  paintCellWith,
  paintEdgeWith,
  paintsAlongStroke,
  type ToolSettings,
} from './tools';

/** How far, in cells, a stroke must go before its direction is read. */
const AXIS_LOCK_CELLS = 0.5;

type MovableSelection = Selection & { type: 'token' | 'light' | 'prop' };

/** What the pointer draws with. */
export type Hand = { settings: ToolSettings; cellPx: number; newId(): string };

/** The stroke under the pointer, as painted over the map it started from. */
export type Stroke = {
  readonly base: GridMap;
  readonly map: GridMap;
  readonly origin: Point;
  readonly last: Point;
  /** The axis a wall settled on once its direction was clear. */
  readonly axis: EdgeAddress['axis'] | null;
  /** The edges a wall tool has taken so far, for the preview. */
  readonly run: readonly EdgeAddress[];
  readonly selection: Selection | null;
  /** How far inside the piece the grab was, in cells, when one is being dragged. */
  readonly grab: { dx: number; dy: number } | null;
  readonly message: string | null;
  /** What was said when the stroke began, for a drag that ends where it started. */
  readonly pickMessage: string | null;
  /** What was picked when the stroke began. */
  readonly before: Selection | null;
  /** The cell of a touch of the Elegir tool, so that a second touch on the same piece can go on to the one below it. */
  readonly tapCell: Cell | null;
};

/** What a stroke leaves when it ends. */
export type StrokeEnd = {
  map: GridMap;
  message: string | null;
  /** What a second touch picks instead of what the stroke had; undefined when it picks nothing else. */
  picked?: Selection | null;
  /** What to go on with: the name of the zone just made, or what is known of the piece just picked. */
  next: 'name' | 'inspect' | null;
};

const layoutOf = ({ width, height }: GridMap, cellPx: number): Layout => ({
  width,
  height,
  cellPx,
});

const cellAt = (point: Point, layout: Layout): Cell | null =>
  cellsAlong(point, point, layout)[0] ?? null;

const sameCell = (a: Cell | null, b: Cell): boolean => a !== null && a.x === b.x && a.y === b.y;

const begin = (map: GridMap, point: Point): Stroke => ({
  base: map,
  map,
  origin: point,
  last: point,
  axis: null,
  run: [],
  selection: null,
  grab: null,
  message: null,
  pickMessage: null,
  before: null,
  tapCell: null,
});

function cornerOf(map: GridMap, { type, id }: Selection): Cell | undefined {
  if (type === 'token') return map.tokens.find((token) => token.id === id);
  if (type === 'light') return map.lights.find((light) => light.id === id);
  return type === 'prop' ? propsOf(map).find((prop) => prop.id === id) : undefined;
}

function startOnPiece(
  stroke: Stroke,
  cell: Cell,
  selection: Selection | null,
  { settings, newId }: Hand,
): Stroke {
  const outcome = applyToolAt(stroke.base, settings, cell, selection, newId, 'keep');
  const piece = dragsPieces(settings) ? outcome.selection : null;
  const corner = piece ? cornerOf(stroke.base, piece) : undefined;
  return {
    ...stroke,
    map: outcome.map,
    selection: outcome.selection,
    grab: corner ? { dx: cell.x - corner.x, dy: cell.y - corner.y } : null,
    message: outcome.message,
    pickMessage: outcome.message,
    before: selection,
    tapCell: settings.tool === 'select' ? cell : null,
  };
}

function drawTo(stroke: Stroke, point: Point, { settings, cellPx }: Hand): Stroke {
  const { map, message } = drawShape(stroke.base, settings, stroke.origin, point, cellPx);
  return { ...stroke, map, message, last: point };
}

/** Puts the tool on a point of the map; null when there is nothing there for it. */
export function startStroke(
  map: GridMap,
  selection: Selection | null,
  point: Point,
  hand: Hand,
): Stroke | null {
  const { settings, cellPx } = hand;
  const layout = layoutOf(map, cellPx);
  const stroke = begin(map, point);
  if (settings.tool === 'shape') return drawTo(stroke, point, hand);
  if (isEntityTool(settings.tool)) {
    const cell = cellAt(point, layout);
    return cell && startOnPiece(stroke, cell, selection, hand);
  }
  if (isEdgeTool(settings.tool)) {
    const edge = snapToEdge(point, layout, snapTolerance(cellPx));
    return edge ? { ...stroke, map: paintEdgeWith(map, settings, edge), run: [edge] } : stroke;
  }
  const cell = cellAt(point, layout);
  return cell ? { ...stroke, map: paintCellWith(map, settings, cell) } : stroke;
}

function spreadZone(stroke: Stroke, point: Point, { settings, cellPx, newId }: Hand): Stroke {
  const layout = layoutOf(stroke.base, cellPx);
  const from = cellAt(stroke.last, layout);
  let { map, selection, message } = stroke;
  for (const cell of cellsAlong(stroke.last, point, layout)) {
    if (sameCell(from, cell)) continue;
    ({ map, selection, message } = applyToolAt(map, settings, cell, selection, newId));
  }
  return { ...stroke, map, selection, message };
}

function dragPiece(stroke: Stroke, point: Point, cellPx: number): Stroke {
  const { base, selection, grab } = stroke;
  const cell = cellAt(point, layoutOf(base, cellPx));
  if (!grab || !selection || !cell) return stroke;
  const to = { x: cell.x - grab.dx, y: cell.y - grab.dy };
  const map = moveSelection(base, selection, to);
  const message =
    map === base
      ? moveBlockedMessage(base, selection as MovableSelection, to) || stroke.pickMessage
      : `«${selectionName(map, selection)}» movido.`;
  return { ...stroke, map, message };
}

/** Lays wall edges along the axis the stroke settled on; until its direction is clear it lays nothing more. */
function layEdges(stroke: Stroke, point: Point, { settings, cellPx }: Hand): Stroke {
  const { origin } = stroke;
  const far = Math.hypot(point.x - origin.x, point.y - origin.y) >= cellPx * AXIS_LOCK_CELLS;
  const axis = stroke.axis ?? (far ? dominantAxis(origin, point) : null);
  if (axis === null) return stroke;
  const laid = stroke.axis ? stroke : { ...stroke, axis, run: [], map: stroke.base, last: origin };
  const edges = edgesAlong(
    laid.last,
    point,
    layoutOf(stroke.base, cellPx),
    snapTolerance(cellPx),
    axis,
  );
  return {
    ...laid,
    run: [...laid.run, ...edges],
    map: edges.reduce((map, edge) => paintEdgeWith(map, settings, edge), laid.map),
  };
}

function moved(stroke: Stroke, point: Point, hand: Hand): Stroke {
  const { settings, cellPx } = hand;
  if (settings.tool === 'shape') return drawTo(stroke, point, hand);
  if (settings.tool === 'zone') return spreadZone(stroke, point, hand);
  if (isEntityTool(settings.tool)) return dragPiece(stroke, point, cellPx);
  if (isEdgeTool(settings.tool)) return layEdges(stroke, point, hand);
  if (!paintsAlongStroke(settings)) return stroke;
  const cells = cellsAlong(stroke.last, point, layoutOf(stroke.base, cellPx));
  return {
    ...stroke,
    map: cells.reduce((map, cell) => paintCellWith(map, settings, cell), stroke.map),
  };
}

export const moveStroke = (stroke: Stroke, point: Point, hand: Hand): Stroke => ({
  ...moved(stroke, point, hand),
  last: point,
});

/** Whether the stroke was a second touch on the piece that was already picked. */
function isSecondTouch({ base, selection, before, tapCell, last }: Stroke, cellPx: number) {
  return (
    tapCell !== null &&
    selection !== null &&
    sameSelection(before, selection) &&
    sameCell(cellAt(last, layoutOf(base, cellPx)), tapCell)
  );
}

export function endStroke(stroke: Stroke, { cellPx }: Pick<Hand, 'cellPx'>): StrokeEnd {
  const { base, map, selection, before, message } = stroke;
  if (isSecondTouch(stroke, cellPx)) {
    const picked = pickAt(base, stroke.tapCell as Cell, selection, 'next');
    return {
      map,
      picked,
      message: pickedMessage(base, picked as Selection),
      next: sameSelection(picked, before) ? null : 'inspect',
    };
  }
  if (isNewZone(base, selection)) {
    return { map, message: 'Zona nueva: escribe su nombre.', next: 'name' };
  }
  const isNewPick = selection !== null && !sameSelection(selection, before);
  return { map, message, next: isNewPick ? 'inspect' : null };
}
