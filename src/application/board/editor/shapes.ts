import {
  type Centre,
  cellRun,
  discCells,
  lineEdges,
  ringEdges,
  type SmoothShape,
  smoothLine,
  smoothRing,
} from '../../../domain/board/edgeShapes';
import type { Cell, EdgeAddress } from '../../../domain/board/edges';
import type { Diagonal, GridMap } from '../../../domain/board/GridMap';
import { clamp } from '../../../domain/shared/clamp';
import { andList } from '../../shared/lists';
import { paintDiagonalCells, paintShape, paintTerrainCells } from './commands/paint';
import type { Layout, Point } from './snapToEdge';

/** What the shape tool draws: a straight line of edges, a ring of them, a stretch of a ring, a solid disc of cells, or a run of cells crossed by a diagonal wall. */
export type ShapeKind = 'line' | 'circle' | 'arc' | 'disc' | 'diagonal';

/** What the edges of a line, circle or arc are: doors make no sense along a long run. */
export type ShapeEdge = 'wall' | 'window';

export type ShapeOptions = {
  shape: ShapeKind;
  shapeEdge: ShapeEdge;
  /** Where an arc starts and ends, in whole degrees clockwise from east. */
  arcFrom: number;
  arcTo: number;
  /** Whether a wall line, circle or arc cuts its steps with diagonal walls; windows have none, so they stay a staircase. */
  smooth: boolean;
  /** The wall the diagonal shape lays across each cell; none takes it away. */
  diagonal: Diagonal;
};

export const SHAPE_LABELS: Readonly<Record<ShapeKind, string>> = {
  line: 'Línea',
  circle: 'Círculo',
  arc: 'Arco',
  disc: 'Relleno',
  diagonal: 'Diagonal',
};

export const DIAGONAL_LABELS: Readonly<Record<Diagonal, string>> = {
  backslash: 'Muro ╲',
  slash: 'Muro ╱',
  none: 'Quitar',
};

export const SHAPE_EDGE_LABELS: Readonly<Record<ShapeEdge, string>> = {
  wall: 'Muros',
  window: 'Ventanas',
};

export type ShapeOutcome = { map: GridMap; message: string };

export const NOTHING_TO_DRAW_MESSAGE = 'Arrastra más lejos para trazar la forma.';

/** The corner of the grid nearest to a point in map pixels, kept on the map. */
export function cornerAt(point: Point, { width, height, cellPx }: Layout): Cell {
  return {
    x: clamp(Math.round(point.x / cellPx), 0, width),
    y: clamp(Math.round(point.y / cellPx), 0, height),
  };
}

/**
 * The centre a press takes, in half cells: the middle of a cell or a corner of the grid, whichever is
 * nearer, so a press inside a cell centres the shape on it and a press by a corner centres it there.
 */
export function centreAt(point: Point, { width, height, cellPx }: Layout): Centre {
  const u = clamp(point.x / cellPx, 0, width);
  const v = clamp(point.y / cellPx, 0, height);
  const corner = { x2: 2 * Math.round(u), y2: 2 * Math.round(v) };
  const middle = { x2: 2 * Math.floor(u) + 1, y2: 2 * Math.floor(v) + 1 };
  const away = (centre: Centre) => (2 * u - centre.x2) ** 2 + (2 * v - centre.y2) ** 2;
  return away(middle) < away(corner) ? middle : corner;
}

const count = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** A radius in half cells, as people say it: 3 or 2,5. */
const radiusText = (radius2: number): string =>
  radius2 % 2 === 0 ? `${radius2 / 2}` : `${(radius2 - 1) / 2},5`;

const EDGE_NAMES: Readonly<Record<ShapeEdge, string>> = { wall: 'muro', window: 'ventana' };

function laidShape(
  map: GridMap,
  options: ShapeOptions,
  shape: SmoothShape,
  title: string,
): ShapeOutcome {
  const { edges, diagonals } = shape;
  if (edges.length + diagonals.length === 0) return { map, message: NOTHING_TO_DRAW_MESSAGE };
  const next = paintShape(map, edges, { kind: options.shapeEdge }, diagonals);
  if (next === map) return { map, message: 'Ya estaba así.' };
  const parts = [
    ...(edges.length > 0 ? [count(edges.length, 'tramo', 'tramos')] : []),
    ...(diagonals.length > 0 ? [count(diagonals.length, 'diagonal', 'diagonales')] : []),
  ];
  const of = diagonals.length === 0 ? ` de ${EDGE_NAMES[options.shapeEdge]}` : '';
  return { map: next, message: `${title}: ${andList(parts)}${of}.` };
}

/** Whether the shape is cut with diagonal walls: only walls have a diagonal, so windows keep the staircase. */
const smooths = (options: ShapeOptions): boolean => options.smooth && options.shapeEdge === 'wall';

const staircase = (edges: EdgeAddress[]): SmoothShape => ({ edges, diagonals: [] });

/** The cell under a point in map pixels, kept on the map. */
const cellUnder = (point: Point, { width, height, cellPx }: Layout): Cell => ({
  x: clamp(Math.floor(point.x / cellPx), 0, width - 1),
  y: clamp(Math.floor(point.y / cellPx), 0, height - 1),
});

function crossedCells(
  map: GridMap,
  options: ShapeOptions,
  from: Point,
  to: Point,
  layout: Layout,
): ShapeOutcome {
  const cells = cellRun(cellUnder(from, layout), cellUnder(to, layout), map.width, map.height);
  const next = paintDiagonalCells(map, cells, options.diagonal);
  if (next === map) return { map, message: 'Ya estaba así.' };
  const total = count(cells.length, 'casilla', 'casillas');
  return {
    map: next,
    message:
      options.diagonal === 'none'
        ? `Diagonales quitadas: ${total}.`
        : `Muro en diagonal: ${total}.`,
  };
}

/**
 * The map with the shape drawn from the point where the pointer pressed to the point where it is now
 * (map pixels): a line between the two nearest corners, or a circle, arc or disc centred on the press
 * with the drag as its radius, in steps of half a cell. The circle and the arc are rings of edges (cut with diagonal walls when `smooth` is on and they are walls), the
 * disc turns its cells into impassable terrain, and the diagonal crosses the cells from the one pressed to the
 * one where the pointer is, in a straight run, with a wall from corner to corner. The same map, with a message, when there is nothing to draw.
 */
export function drawShape(
  map: GridMap,
  options: ShapeOptions,
  from: Point,
  to: Point,
  cellPx: number,
): ShapeOutcome {
  const layout = { width: map.width, height: map.height, cellPx };
  if (options.shape === 'diagonal') return crossedCells(map, options, from, to, layout);
  if (options.shape === 'line') {
    const [a, b] = [cornerAt(from, layout), cornerAt(to, layout)];
    const shape = smooths(options)
      ? smoothLine(a, b, map.width, map.height)
      : staircase(lineEdges(a, b, map.width, map.height));
    return laidShape(map, options, shape, 'Línea');
  }
  const centre = centreAt(from, layout);
  const radius2 = Math.round(
    Math.hypot((to.x / cellPx) * 2 - centre.x2, (to.y / cellPx) * 2 - centre.y2),
  );
  if (radius2 < 1) return { map, message: NOTHING_TO_DRAW_MESSAGE };
  const radius = radiusText(radius2);
  if (options.shape === 'disc') {
    const cells = discCells(centre, radius2, map.width, map.height);
    if (cells.length === 0) return { map, message: NOTHING_TO_DRAW_MESSAGE };
    const next = paintTerrainCells(map, cells, 'impassable');
    return {
      map: next,
      message:
        next === map
          ? 'Ya estaba así.'
          : `Relleno de radio ${radius}: ${count(cells.length, 'casilla intransitable', 'casillas intransitables')}.`,
    };
  }
  if (options.shape === 'arc') {
    const arc = { from: options.arcFrom, to: options.arcTo };
    const shape = smooths(options)
      ? smoothRing(centre, radius2, map.width, map.height, arc)
      : staircase(ringEdges(centre, radius2, map.width, map.height, arc));
    return laidShape(map, options, shape, `Arco de radio ${radius}, de ${arc.from}° a ${arc.to}°`);
  }
  const shape = smooths(options)
    ? smoothRing(centre, radius2, map.width, map.height)
    : staircase(ringEdges(centre, radius2, map.width, map.height));
  return laidShape(map, options, shape, `Círculo de radio ${radius}`);
}
