import { type GridMap, MAX_CELL_PX, MIN_CELL_PX } from '../../../domain/board/GridMap';
import { clamp } from '../../../domain/shared/clamp';
import { andList } from '../../shared/lists';
import { counted } from '../../shared/plural';

export type Grid = GridMap['grid'];

export type ImagePoint = { x: number; y: number };
export type ImageSize = { width: number; height: number };
export type Rect = { x: number; y: number; width: number; height: number };

export const CALIBRATION_CELLS = 3;
/** As a share of the longer side. */
export const SQUARE_TOLERANCE = 0.25;

export type CalibrationProblem = 'too_small' | 'too_big' | 'not_square';

export type Calibration = { ok: true; grid: Grid } | { ok: false; problem: CalibrationProblem };

export const CALIBRATION_MESSAGES: Readonly<Record<CalibrationProblem, string>> = {
  too_small: 'Ese recuadro es muy pequeño: abarca tres casillas de ancho y de alto del dibujo.',
  too_big: 'Ese recuadro es enorme para tres casillas: revisa que abarque solo 3×3 del dibujo.',
  not_square:
    'Una casilla es cuadrada: ajusta el recuadro para que mida lo mismo de ancho que de alto.',
};

/** The grid repeats, so a line a period away is the same line. */
const wrap = (value: number, period: number): number => ((value % period) + period) % period;

export function rectBetween(a: ImagePoint, b: ImagePoint, image: ImageSize): Rect {
  const x0 = clamp(Math.min(a.x, b.x), 0, image.width);
  const y0 = clamp(Math.min(a.y, b.y), 0, image.height);
  const x1 = clamp(Math.max(a.x, b.x), 0, image.width);
  const y1 = clamp(Math.max(a.y, b.y), 0, image.height);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** Centred on the 3×3 cells, which spreads the drag error over the four sides. */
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

/** The same grid when the offset is not whole or changes nothing. */
export function withOffset(grid: Grid, offsetX: number, offsetY: number): Grid {
  if (!isWhole(offsetX, offsetY)) return grid;
  const x = wrap(offsetX, grid.cellPx);
  const y = wrap(offsetY, grid.cellPx);
  return x === grid.offsetX && y === grid.offsetY ? grid : { ...grid, offsetX: x, offsetY: y };
}

export const nudgeOffset = (grid: Grid, dx: number, dy: number): Grid =>
  withOffset(grid, grid.offsetX + dx, grid.offsetY + dy);

/**
 * Keeps the line nearest `anchor` in place. The same grid when the size is invalid or unchanged.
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

export function defaultGrid(map: ImageSize, image: ImageSize): Grid {
  const fit = Math.floor(Math.min(image.width / map.width, image.height / map.height));
  return { cellPx: clamp(fit, MIN_CELL_PX, MAX_CELL_PX), offsetX: 0, offsetY: 0 };
}

export function missingCells(map: ImageSize, grid: Grid, image: ImageSize) {
  const inside = (side: number, offset: number, cells: number) =>
    Math.max(0, cells - Math.floor((side - offset) / grid.cellPx));
  return {
    columns: inside(image.width, grid.offsetX, map.width),
    rows: inside(image.height, grid.offsetY, map.height),
  };
}

export function placeBackground(grid: Grid, cellPx: number, image: ImageSize): Rect {
  const scale = cellPx / grid.cellPx;
  return {
    x: -grid.offsetX * scale,
    y: -grid.offsetY * scale,
    width: image.width * scale,
    height: image.height * scale,
  };
}

export const describeGrid = (grid: Grid): string =>
  `Casillas de ${grid.cellPx} píxeles; la primera línea está a ${grid.offsetX} píxeles del borde izquierdo y a ${grid.offsetY} del superior.`;

export function describeMissing(missing: { columns: number; rows: number }): string | null {
  const parts = [
    missing.columns > 0 ? counted(missing.columns, 'columna', 'columnas') : null,
    missing.rows > 0 ? counted(missing.rows, 'fila', 'filas') : null,
  ].filter((part) => part !== null);
  return parts.length === 0
    ? null
    : `Con esta rejilla al mapa le faltan ${andList(parts)} de dibujo: esas casillas se verán sin imagen.`;
}
