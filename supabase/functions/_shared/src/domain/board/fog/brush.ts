// Generated from src/domain/board/fog/brush.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../edges.ts';

/** Per request: a map is at most 60 by 60, so a whole one goes in two. */
export const MAX_FOG_CELLS = 1800;

/** Sides in cells of a square centred on the pointed cell. */
export const BRUSH_SIZES = [1, 3, 5] as const;
export type BrushSize = (typeof BRUSH_SIZES)[number];

export function brushFootprint(at: Cell, size: BrushSize, width: number, height: number): Cell[] {
  const reach = (size - 1) / 2;
  const cells: Cell[] = [];
  for (let y = at.y - reach; y <= at.y + reach; y++) {
    for (let x = at.x - reach; x <= at.x + reach; x++) {
      if (x >= 0 && x < width && y >= 0 && y < height) cells.push({ x, y });
    }
  }
  return cells;
}

/** Both ends included, so that a fast drag leaves no gaps. */
export function cellsBetween(from: Cell, to: Cell): Cell[] {
  const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
  if (steps === 0) return [from];
  return Array.from({ length: steps + 1 }, (_, step) => ({
    x: Math.round(from.x + ((to.x - from.x) * step) / steps),
    y: Math.round(from.y + ((to.y - from.y) * step) / steps),
  }));
}

export function addCells(current: readonly Cell[], more: readonly Cell[]): Cell[] {
  const known = new Set(current.map(({ x, y }) => `${x},${y}`));
  const added: Cell[] = [];
  for (const cell of more) {
    const key = `${cell.x},${cell.y}`;
    if (!known.has(key)) {
      known.add(key);
      added.push(cell);
    }
  }
  return [...current, ...added];
}

export function fogBatches(cells: readonly Cell[]): Cell[][] {
  return Array.from({ length: Math.ceil(cells.length / MAX_FOG_CELLS) }, (_, index) =>
    cells.slice(index * MAX_FOG_CELLS, (index + 1) * MAX_FOG_CELLS),
  );
}
