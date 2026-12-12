import { type GridMap, MAX_CELL_PX, MIN_CELL_PX } from '../../../domain/board/GridMap';

export type Grid = GridMap['grid'];

export type ImagePoint = { x: number; y: number };
export type ImageSize = { width: number; height: number };
/** A box on the picture, in picture pixels. */
export type Rect = { x: number; y: number; width: number; height: number };

/** The box the person drags covers this many cells on each side. */
export const CALIBRATION_CELLS = 3;
/** How much taller than wide (or wider than tall) the box may be, as a share of its longer side. */
export const SQUARE_TOLERANCE = 0.25;

export type CalibrationProblem = 'too_small' | 'too_big' | 'not_square';

export type Calibration = { ok: true; grid: Grid } | { ok: false; problem: CalibrationProblem };

export const CALIBRATION_MESSAGES: Readonly<Record<CalibrationProblem, string>> = {
  too_small: 'Ese recuadro es muy pequeño: abarca tres casillas de ancho y de alto del dibujo.',
  too_big: 'Ese recuadro es enorme para tres casillas: revisa que abarque solo 3×3 del dibujo.',
  not_square:
    'Una casilla es cuadrada: ajusta el recuadro para que mida lo mismo de ancho que de alto.',
};

/** `value` brought into [0, period) by whole periods: the grid repeats, so a line a period away is the same line. */
const wrap = (value: number, period: number): number => ((value % period) + period) % period;

const clamp = (value: number, low: number, high: number): number =>
  Math.min(Math.max(value, low), high);

/** The box between two points of the picture, whichever way it was dragged, kept inside the picture. */
export function rectBetween(a: ImagePoint, b: ImagePoint, image: ImageSize): Rect {
  const x0 = clamp(Math.min(a.x, b.x), 0, image.width);
  const y0 = clamp(Math.min(a.y, b.y), 0, image.height);
  const x1 = clamp(Math.max(a.x, b.x), 0, image.width);
  const y1 = clamp(Math.max(a.y, b.y), 0, image.height);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/**
 * The grid whose cells make the box exactly 3×3: the cell is a third of the box (the mean of its two
 * sides, rounded), and the grid lines are placed so that the box sits centred on its nine cells, which
 * spreads the error of the drag over its four sides. A box that cannot be three cells of a map is refused.
 */
export function gridFromRect(rect: Rect): Calibration {
  const cellPx = Math.round((rect.width + rect.height) / 2 / CALIBRATION_CELLS);
  if (cellPx < MIN_CELL_PX) return { ok: false, problem: 'too_small' };
  if (cellPx > MAX_CELL_PX) return { ok: false, problem: 'too_big' };
  const longer = Math.max(rect.width, rect.height);
  if (Math.abs(rect.width - rect.height) / longer > SQUARE_TOLERANCE) {
    return { ok: false, problem: 'not_square' };
  }
  const first = (start: number, side: number) =>
    // Stryker disable next-line ArithmeticOperator: equivalent, three whole cells more or less wrap to the same line
    wrap(Math.round(start + side / 2 - (CALIBRATION_CELLS * cellPx) / 2), cellPx);
  return {
    ok: true,
    grid: { cellPx, offsetX: first(rect.x, rect.width), offsetY: first(rect.y, rect.height) },
  };
}

const isWhole = (...values: number[]): boolean => values.every(Number.isInteger);

/** The grid slid to the offset, which wraps around the cell; the same grid when the offset is not whole or does not change it. */
export function withOffset(grid: Grid, offsetX: number, offsetY: number): Grid {
  if (!isWhole(offsetX, offsetY)) return grid;
  const x = wrap(offsetX, grid.cellPx);
  const y = wrap(offsetY, grid.cellPx);
  return x === grid.offsetX && y === grid.offsetY ? grid : { ...grid, offsetX: x, offsetY: y };
}

/** The grid moved by whole picture pixels. */
export const nudgeOffset = (grid: Grid, dx: number, dy: number): Grid =>
  withOffset(grid, grid.offsetX + dx, grid.offsetY + dy);

/**
 * The grid with another cell size that keeps in place the line nearest to `anchor` on each axis, so
 * that what the person is looking at stays aligned while the rest of the grid stretches. The same grid
 * when the size is not whole, is outside the limits of a map or is the one it has.
 */
export function resizeCell(grid: Grid, cellPx: number, anchor: ImagePoint): Grid {
  if (!Number.isInteger(cellPx) || cellPx < MIN_CELL_PX || cellPx > MAX_CELL_PX) return grid;
  if (cellPx === grid.cellPx) return grid;
  const keep = (offset: number, at: number) => {
    const line = Math.round((at - offset) / grid.cellPx);
    return wrap(offset + line * grid.cellPx, cellPx);
  };
  return {
    cellPx,
    offsetX: keep(grid.offsetX, anchor.x),
    offsetY: keep(grid.offsetY, anchor.y),
  };
}

/** A first guess for a picture just uploaded: the biggest whole cell with which the map fits inside it, from its corner. */
export function defaultGrid(map: ImageSize, image: ImageSize): Grid {
  const fit = Math.floor(Math.min(image.width / map.width, image.height / map.height));
  return { cellPx: clamp(fit, MIN_CELL_PX, MAX_CELL_PX), offsetX: 0, offsetY: 0 };
}

/** How many columns and rows of the map fall outside the picture with this grid. */
export function missingCells(map: ImageSize, grid: Grid, image: ImageSize) {
  const inside = (side: number, offset: number, cells: number) =>
    Math.max(0, cells - Math.floor((side - offset) / grid.cellPx));
  return {
    columns: inside(image.width, grid.offsetX, map.width),
    rows: inside(image.height, grid.offsetY, map.height),
  };
}

/** Where the picture lies in map pixels when a cell is `cellPx` on screen: its corner and its size. */
export function placeBackground(grid: Grid, cellPx: number, image: ImageSize): Rect {
  const scale = cellPx / grid.cellPx;
  return {
    x: -grid.offsetX * scale,
    y: -grid.offsetY * scale,
    width: image.width * scale,
    height: image.height * scale,
  };
}

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

/** The grid in words, for whoever cannot see the lines. */
export const describeGrid = (grid: Grid): string =>
  `Casillas de ${grid.cellPx} píxeles; la primera línea está a ${grid.offsetX} píxeles del borde izquierdo y a ${grid.offsetY} del superior.`;

/** What a map that goes past the picture loses, in words; null when the picture covers the whole map. */
export function describeMissing(missing: { columns: number; rows: number }): string | null {
  const parts = [
    missing.columns > 0 ? plural(missing.columns, 'columna', 'columnas') : null,
    missing.rows > 0 ? plural(missing.rows, 'fila', 'filas') : null,
  ].filter((part) => part !== null);
  return parts.length === 0
    ? null
    : `Con esta rejilla al mapa le faltan ${parts.join(' y ')} de dibujo: esas casillas se verán sin imagen.`;
}
