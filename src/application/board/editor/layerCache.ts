import type { Cell } from '../../../domain/board/edges';
import type { GridMap, Zone } from '../../../domain/board/GridMap';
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
};

/** What the still layers were drawn from: how (the frame) and what (the map). */
export type LayerKey = { frame: readonly unknown[]; map: GridMap };

/** The key of a cache: where the map sits only matters to a cache of the window. */
export function staticLayerKey(inputs: LayerInputs, plan: CachePlan): LayerKey {
  const { map, view, screen, pixelRatio, theme } = inputs;
  const frame = [plan, view.cellPx, pixelRatio, theme];
  return {
    frame: plan === 'map' ? frame : [...frame, view.x, view.y, screen.width, screen.height],
    map,
  };
}

/** What a cache needs: nothing, everything, or the cells of a part of the map. */
export type Refresh = { kind: 'none' } | { kind: 'all' } | { kind: 'part'; cells: Window };

const NOTHING: Refresh = { kind: 'none' };
const EVERYTHING: Refresh = { kind: 'all' };

/** Whether the parts of the map the still layers show are the same objects, which the editor commands keep for what they do not touch. */
const sameStill = (a: GridMap, b: GridMap): boolean =>
  a.width === b.width &&
  a.height === b.height &&
  a.terrain === b.terrain &&
  a.edges === b.edges &&
  a.zones === b.zones &&
  a.tokens === b.tokens &&
  a.lights === b.lights;

/**
 * What a cache drawn for `before` needs to show `after`: nothing when they draw the same; everything
 * when the frame (plan, zoom, ratio, colours, or the window for a window cache) or the size changed;
 * otherwise the box of the cells that changed, one cell wider on each side for the walls and doors that
 * spill over their line.
 */
export function refreshOf(before: LayerKey | null, after: LayerKey): Refresh {
  if (
    before === null ||
    before.frame.length !== after.frame.length ||
    before.frame.some((part, at) => !Object.is(part, after.frame[at]))
  ) {
    return EVERYTHING;
  }
  if (sameStill(before.map, after.map)) return NOTHING;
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

/** The cells whose look changed between two maps of the same size, or null when the size changed. */
export function changedCells(before: GridMap, after: GridMap): Cell[] | null {
  const { width, height } = after;
  if (before.width !== width || before.height !== height) return null;
  const cells: Cell[] = [];
  if (before.terrain !== after.terrain) {
    after.terrain.forEach((terrain, index) => {
      if (terrain !== before.terrain[index]) cells.push(cellOf(index, width));
    });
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
  const pieces = before.tokens !== after.tokens || before.lights !== after.lights;
  if (before.zones !== after.zones || pieces) {
    const changed = (zone: Zone, others: readonly Zone[]) => pieces || !others.includes(zone);
    for (const zone of [...before.zones, ...after.zones]) {
      const others = before.zones.includes(zone) ? after.zones : before.zones;
      if (!changed(zone, others)) continue;
      for (const index of zone.cells) cells.push(cellOf(index, width));
    }
  }
  return cells;
}
