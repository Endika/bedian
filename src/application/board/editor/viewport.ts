import type { Point } from './snapToEdge';

/**
 * `cellPx` in CSS px; `x`, `y` is where the map's corner falls: map pixel = screen point - (x, y).
 */
export type View = { cellPx: number; x: number; y: number };

export type Size = { width: number; height: number };

export type Window = { column0: number; column1: number; row0: number; row1: number };

/** C8 zoom limits: below 12 px a cell is a speck, above 72 px a 60-cell map is a wall of pixels. */
export const MIN_CELL_PX = 12;
export const MAX_CELL_PX = 72;
export const BASE_CELL_PX = 32;
export const ZOOM_STEP = 1.25;
export const FIT_PADDING = 24;
/** So the map cannot be lost. */
export const KEEP_IN_VIEW = 48;
/** Wheel pixels that double or halve the zoom: about two mouse notches per step. */
const WHEEL_PIXELS_PER_DOUBLING = 350;
/** Caps the big deltas of a fast trackpad. */
const WHEEL_LIMIT = 2;
const LINE_PIXELS = 16;
const PAGE_PIXELS = 400;

const clampCellPx = (cellPx: number): number =>
  Math.min(Math.max(cellPx, MIN_CELL_PX), MAX_CELL_PX);

export const zoomPercent = (cellPx: number): number => Math.round((cellPx / BASE_CELL_PX) * 100);

export const toMap = (view: View, screen: Point): Point => ({
  x: screen.x - view.x,
  y: screen.y - view.y,
});

/** `cellPx` is clamped; the map point under `anchor` stays. */
export function zoomAround(view: View, cellPx: number, anchor: Point): View {
  const next = clampCellPx(cellPx);
  const ratio = next / view.cellPx;
  return {
    cellPx: next,
    x: anchor.x - (anchor.x - view.x) * ratio,
    y: anchor.y - (anchor.y - view.y) * ratio,
  };
}

export const zoomBy = (view: View, factor: number, anchor: Point): View =>
  zoomAround(view, view.cellPx * factor, anchor);

export const stepZoom = (view: View, direction: 1 | -1, screen: Size): View =>
  zoomBy(view, direction === 1 ? ZOOM_STEP : 1 / ZOOM_STEP, {
    x: screen.width / 2,
    y: screen.height / 2,
  });

/** Up zooms in; `deltaMode` counts pixels, lines or pages. */
export function wheelFactor(deltaY: number, deltaMode: number): number {
  const unit = deltaMode === 1 ? LINE_PIXELS : deltaMode === 2 ? PAGE_PIXELS : 1;
  const factor = 2 ** ((-deltaY * unit) / WHEEL_PIXELS_PER_DOUBLING);
  return Math.min(Math.max(factor, 1 / WHEEL_LIMIT), WHEEL_LIMIT);
}

/** All of the map when it is smaller than `KEEP_IN_VIEW`. */
export function keepInReach(view: View, map: Size, screen: Size): View {
  const reach = (offset: number, cells: number, room: number) => {
    const span = cells * view.cellPx;
    const keep = Math.min(KEEP_IN_VIEW, span);
    return Math.min(Math.max(offset, keep - span), room - keep);
  };
  return {
    cellPx: view.cellPx,
    x: reach(view.x, map.width, screen.width),
    y: reach(view.y, map.height, screen.height),
  };
}

export const panBy = (view: View, dx: number, dy: number, map: Size, screen: Size): View =>
  keepInReach({ cellPx: view.cellPx, x: view.x + dx, y: view.y + dy }, map, screen);

export type Inset = { top: number; right: number; bottom: number; left: number };

export const NO_INSET: Inset = { top: 0, right: 0, bottom: 0, left: 0 };

export function joinInsets(a: Inset, b: Inset): Inset {
  const joined = {
    top: Math.max(a.top, b.top),
    right: Math.max(a.right, b.right),
    bottom: Math.max(a.bottom, b.bottom),
    left: Math.max(a.left, b.left),
  };
  const same = (Object.keys(joined) as (keyof Inset)[]).every((side) => joined[side] === a[side]);
  return same ? a : joined;
}

export function wholeInSight(view: View, map: Size, screen: Size, inset: Inset): boolean {
  const SLACK = 1;
  return (
    view.x >= inset.left - SLACK &&
    view.y >= inset.top - SLACK &&
    view.x + map.width * view.cellPx <= screen.width - inset.right + SLACK &&
    view.y + map.height * view.cellPx <= screen.height - inset.bottom + SLACK
  );
}

export function fitView(map: Size, screen: Size, inset: Inset = NO_INSET): View {
  const width = screen.width - inset.left - inset.right;
  const height = screen.height - inset.top - inset.bottom;
  const room = (size: number, cells: number) => (size - 2 * FIT_PADDING) / cells;
  const cellPx = clampCellPx(
    Math.floor(Math.min(room(width, map.width), room(height, map.height))),
  );
  return {
    cellPx,
    x: Math.round(inset.left + (width - map.width * cellPx) / 2),
    y: Math.round(inset.top + (height - map.height * cellPx) / 2),
  };
}

const distance = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y);
const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Zoom follows the fingers' spread, pan their midpoint. */
export function pinchView(
  start: View,
  from: readonly [Point, Point],
  to: readonly [Point, Point],
): View {
  const before = distance(from[0], from[1]);
  const factor = before === 0 ? 1 : distance(to[0], to[1]) / before;
  const anchor = middle(from[0], from[1]);
  const now = middle(to[0], to[1]);
  const zoomed = zoomBy(start, factor, anchor);
  return { cellPx: zoomed.cellPx, x: zoomed.x + now.x - anchor.x, y: zoomed.y + now.y - anchor.y };
}

export function visibleWindow(view: View, map: Size, screen: Size): Window {
  const first = (offset: number) => Math.floor(-offset / view.cellPx);
  const last = (offset: number, size: number) => Math.ceil((size - offset) / view.cellPx);
  return {
    column0: Math.max(0, first(view.x)),
    column1: Math.min(map.width, last(view.x, screen.width)),
    row0: Math.max(0, first(view.y)),
    row1: Math.min(map.height, last(view.y, screen.height)),
  };
}

export function zoomKey(key: string): 'in' | 'out' | 'fit' | null {
  if (key === '+' || key === '=') return 'in';
  if (key === '-' || key === '_') return 'out';
  return key === '0' ? 'fit' : null;
}

export const REVEAL_MARGIN = 16;

export function revealCell(
  view: View,
  cell: { x: number; y: number },
  screen: Size,
  inset: Inset = NO_INSET,
): View {
  const shift = (offset: number, at: number, start: number, end: number) => {
    const near = offset + at * view.cellPx;
    if (near < start + REVEAL_MARGIN) return offset + start + REVEAL_MARGIN - near;
    const far = near + view.cellPx + REVEAL_MARGIN;
    return offset - Math.max(0, far - end);
  };
  const x = shift(view.x, cell.x, inset.left, screen.width - inset.right);
  const y = shift(view.y, cell.y, inset.top, screen.height - inset.bottom);
  return x === view.x && y === view.y ? view : { cellPx: view.cellPx, x, y };
}
