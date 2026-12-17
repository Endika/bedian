import type { Cell } from '../../../domain/board/edges';
import type { GridMap, Light, Zone } from '../../../domain/board/GridMap';
import { lightCell } from '../../../domain/board/lights';
import { propCells, propsOf } from '../../../domain/board/props';
import type { Size, View, Window } from './viewport';

/** Backing pixels the cache of the whole map may take; past it, only what is on the screen is cached. */
export const CACHE_BUDGET = 8_000_000;
/** The longest side a canvas takes in every browser. */
export const CACHE_MAX_SIDE = 4096;

/**
 * What the cache of the still layers (ground, terrain, zones, walls) holds: the whole map at the current
 * zoom, so that a pan only moves it, or, when that would be too big, the window on the screen.
 */
export type CachePlan = 'map' | 'window';

export function cachePlan(map: Size, cellPx: number, pixelRatio: number): CachePlan {
  const width = map.width * cellPx * pixelRatio;
  const height = map.height * cellPx * pixelRatio;
  const fits = width <= CACHE_MAX_SIDE && height <= CACHE_MAX_SIDE;
  return fits && width * height <= CACHE_BUDGET ? 'map' : 'window';
}

export type LayerInputs = {
  map: GridMap;
  view: View;
  screen: Size;
  pixelRatio: number;
  /** Bumped each time the colours change. */
  theme: number;
  /** Whether a wall tool is in hand, which brings the walls forward. */
  edgeFocus: boolean;
  /** The picture under the grid, as the screen holds it, or null: only whether it is the same one matters. */
  background: unknown;
};

/** What the still layers were drawn from: how (the frame) and what (the map). */
export type LayerKey = { frame: readonly unknown[]; map: GridMap; background: unknown };

/** The key of a cache: how it is drawn (plan, zoom, ratio, colours, the layer in hand) and, for a cache of the window only, where the map sits. */
export function staticLayerKey(inputs: LayerInputs, plan: CachePlan): LayerKey {
  const { map, view, screen, pixelRatio, theme, edgeFocus, background } = inputs;
  const frame = [plan, view.cellPx, pixelRatio, theme, edgeFocus];
  return {
    frame: plan === 'map' ? frame : [...frame, view.x, view.y, screen.width, screen.height],
    map,
    background,
  };
}

/** Whether the parts of the map the still layers show are the same objects, which the editor commands keep for what they do not touch. */
const sameStill = (a: GridMap, b: GridMap): boolean =>
  a.width === b.width &&
  a.height === b.height &&
  a.terrain === b.terrain &&
  a.floor === b.floor &&
  a.diagonals === b.diagonals &&
  a.props === b.props &&
  a.edges === b.edges &&
  a.zones === b.zones &&
  a.tokens === b.tokens &&
  a.lights === b.lights &&
  a.grid === b.grid &&
  a.gridShown === b.gridShown &&
  a.wallsShown === b.wallsShown &&
  a.background === b.background;

/** Where the corner of the map sits in the key of a cache of the window. */
const PLACE = { x: 5, y: 6 } as const;

/**
 * What a cache needs: nothing, everything, the cells of a part of the map, or, for a cache of the window
 * after a pan, to move what it has by `dx`, `dy` screen pixels and draw the strips that came into view.
 */
export type Refresh =
  | { kind: 'none' }
  | { kind: 'all' }
  | { kind: 'part'; cells: Window }
  | { kind: 'shift'; dx: number; dy: number };

const NOTHING: Refresh = { kind: 'none' };
const EVERYTHING: Refresh = { kind: 'all' };

/**
 * What a cache drawn for `before` needs to show `after`: nothing when they draw the same; everything
 * when the frame (plan, zoom, ratio, colours, or the window for a window cache) or the size changed;
 * otherwise the box of the cells that changed, one cell wider on each side for the walls and doors that
 * spill over their line.
 */
export function refreshOf(before: LayerKey | null, after: LayerKey): Refresh {
  if (before === null || before.frame.length !== after.frame.length) return EVERYTHING;
  if (before.background !== after.background) return EVERYTHING;
  const moved = before.frame.flatMap((part, at) => (Object.is(part, after.frame[at]) ? [] : [at]));
  if (moved.length > 0) {
    const panned = moved.every((at) => at === PLACE.x || at === PLACE.y);
    if (!panned || !sameStill(before.map, after.map)) return EVERYTHING;
    const at = (key: LayerKey, index: number) => key.frame[index] as number;
    return {
      kind: 'shift',
      dx: at(after, PLACE.x) - at(before, PLACE.x),
      dy: at(after, PLACE.y) - at(before, PLACE.y),
    };
  }
  const cells = changedCells(before.map, after.map);
  return cells === null ? EVERYTHING : boxOf(cells, after.map);
}

function boxOf(cells: Cell[], map: GridMap): Refresh {
  if (cells.length === 0) return NOTHING;
  const xs = cells.map((cell) => cell.x);
  const ys = cells.map((cell) => cell.y);
  return {
    kind: 'part',
    cells: {
      column0: Math.max(0, Math.min(...xs) - 1),
      column1: Math.min(map.width, Math.max(...xs) + 2),
      row0: Math.max(0, Math.min(...ys) - 1),
      row1: Math.min(map.height, Math.max(...ys) + 2),
    },
  };
}

const cellOf = (index: number, width: number): Cell => ({
  x: index % width,
  y: Math.floor(index / width),
});

/** The cells under the tokens and lights that were added, removed or changed, before and after. */
function piecesCells(before: GridMap, after: GridMap): Set<number> {
  const touched = new Set<number>();
  const differing = <T>(a: readonly T[], b: readonly T[]) => [
    ...a.filter((item) => !b.includes(item)).map((item) => [before, item] as const),
    ...b.filter((item) => !a.includes(item)).map((item) => [after, item] as const),
  ];
  for (const [map, token] of differing(before.tokens, after.tokens)) {
    for (let y = token.y; y < token.y + token.size; y++) {
      for (let x = token.x; x < token.x + token.size; x++) touched.add(y * map.width + x);
    }
  }
  const indexOf = (map: GridMap, light: Light): number => {
    const at = lightCell(map, light);
    return at.y * map.width + at.x;
  };
  for (const [map, light] of differing(before.lights, after.lights)) {
    touched.add(indexOf(map, light));
  }
  for (const light of after.lights) {
    const was = before.lights.find((one) => one.id === light.id);
    if (was && indexOf(before, was) !== indexOf(after, light)) {
      touched.add(indexOf(before, was)).add(indexOf(after, light));
    }
  }
  return touched;
}

/**
 * The zones whose label may have moved because a piece came or went: those with a touched cell, and,
 * since a label takes the cells another zone's label did not, those that share cells with them.
 */
function zonesNear(zones: readonly Zone[], touched: ReadonlySet<number>): Zone[] {
  const near = new Set(zones.filter((zone) => zone.cells.some((index) => touched.has(index))));
  let grown = true;
  while (grown) {
    grown = false;
    const cellsNear = new Set([...near].flatMap((zone) => zone.cells));
    for (const zone of zones) {
      if (near.has(zone) || !zone.cells.some((index) => cellsNear.has(index))) continue;
      near.add(zone);
      grown = true;
    }
  }
  return [...near];
}

/** The cells whose look changed between two maps of the same size, or null when the size, the grid or the background changed, which touch every cell. */
export function changedCells(before: GridMap, after: GridMap): Cell[] | null {
  const { width, height } = after;
  if (before.width !== width || before.height !== height) return null;
  if (before.grid !== after.grid || before.background !== after.background) return null;
  if (before.gridShown !== after.gridShown || before.wallsShown !== after.wallsShown) return null;
  const cells: Cell[] = [];
  if (before.terrain !== after.terrain) {
    after.terrain.forEach((terrain, index) => {
      if (terrain !== before.terrain[index]) cells.push(cellOf(index, width));
    });
  }
  if (before.floor !== after.floor) {
    after.floor.forEach((material, index) => {
      if (material !== before.floor[index]) cells.push(cellOf(index, width));
    });
  }
  if (before.diagonals !== after.diagonals) {
    after.diagonals.forEach((diagonal, index) => {
      if (diagonal !== before.diagonals[index]) cells.push(cellOf(index, width));
    });
  }
  if (before.props !== after.props) {
    const was = propsOf(before);
    const now = propsOf(after);
    for (const prop of [
      ...was.filter((p) => !now.includes(p)),
      ...now.filter((p) => !was.includes(p)),
    ]) {
      for (const { x, y } of propCells(prop)) cells.push({ x, y });
    }
  }
  if (before.edges !== after.edges) {
    after.edges.horizontal.forEach((edge, index) => {
      if (edge === before.edges.horizontal[index]) return;
      const { x, y } = cellOf(index, width);
      cells.push({ x, y: Math.min(y, height - 1) }, { x, y: Math.max(y - 1, 0) });
    });
    after.edges.vertical.forEach((edge, index) => {
      if (edge === before.edges.vertical[index]) return;
      const x = index % (width + 1);
      const y = (index - x) / (width + 1);
      cells.push({ x: Math.min(x, width - 1), y }, { x: Math.max(x - 1, 0), y });
    });
  }
  const touched = piecesCells(before, after);
  if (before.zones === after.zones && touched.size === 0) return cells;
  const old = new Set(before.zones);
  const now = new Set(after.zones);
  const moved = [...old, ...now].filter((zone) => !(old.has(zone) && now.has(zone)));
  for (const zone of [...moved, ...zonesNear(after.zones, touched)]) {
    for (const index of zone.cells) cells.push(cellOf(index, width));
  }
  return cells;
}

/**
 * The cells under the strips of the screen a pan by `dx`, `dy` brought into view: a column of the screen
 * on the side the map moved away from, and a row likewise. Strips outside the map are left out.
 */
export function exposedCells(
  view: View,
  screen: Size,
  map: Size,
  dx: number,
  dy: number,
): Window[] {
  const { cellPx } = view;
  const cells = (x0: number, x1: number, y0: number, y1: number): Window => ({
    column0: Math.max(0, Math.floor((x0 - view.x) / cellPx)),
    column1: Math.min(map.width, Math.ceil((x1 - view.x) / cellPx)),
    row0: Math.max(0, Math.floor((y0 - view.y) / cellPx)),
    row1: Math.min(map.height, Math.ceil((y1 - view.y) / cellPx)),
  });
  const strips = [
    dx > 0 ? cells(0, dx, 0, screen.height) : null,
    dx < 0 ? cells(screen.width + dx, screen.width, 0, screen.height) : null,
    dy > 0 ? cells(0, screen.width, 0, dy) : null,
    dy < 0 ? cells(0, screen.width, screen.height + dy, screen.height) : null,
  ];
  return strips.filter((w): w is Window => w !== null && w.column0 < w.column1 && w.row0 < w.row1);
}
