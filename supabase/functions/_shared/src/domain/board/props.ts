// Generated from src/domain/board/props.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import type { GridMap, PlacedProp } from './GridMap.ts';
import { type PropDefinition, propById } from './propCatalog.ts';

/** Cells wide and tall once turned: a quarter turn swaps them. */
export function turnedSize(
  definition: Pick<PropDefinition, 'width' | 'height'>,
  rotation: PlacedProp['rotation'],
): { width: number; height: number } {
  const sideways = rotation === 90 || rotation === 270;
  return sideways
    ? { width: definition.height, height: definition.width }
    : { width: definition.width, height: definition.height };
}

/** The props placed on the map; a map saved before there were props has none. */
export const propsOf = (map: Pick<GridMap, 'props'>): readonly PlacedProp[] => map.props ?? [];

export type Box = { x: number; y: number; width: number; height: number };

/** The rectangle of cells a prop covers; null when its catalogue id is unknown. */
export function propBox(prop: Pick<PlacedProp, 'propId' | 'x' | 'y' | 'rotation'>): Box | null {
  const definition = propById(prop.propId);
  return definition ? { x: prop.x, y: prop.y, ...turnedSize(definition, prop.rotation) } : null;
}

/** Every cell a prop covers, row by row; none when its catalogue id is unknown. */
export function propCells(prop: Pick<PlacedProp, 'propId' | 'x' | 'y' | 'rotation'>): Cell[] {
  const box = propBox(prop);
  if (!box) return [];
  const cells: Cell[] = [];
  for (let y = box.y; y < box.y + box.height; y++) {
    for (let x = box.x; x < box.x + box.width; x++) cells.push({ x, y });
  }
  return cells;
}

/** The rectangles of the props of the map that have the property. */
export function propBoxesWhere(map: GridMap, property: 'blocksMove' | 'blocksSight'): Box[] {
  return propsOf(map).flatMap((prop) => {
    const box = propBox(prop);
    return box && (propById(prop.propId) as PropDefinition)[property] ? [box] : [];
  });
}

/** The cells, as indices `y * width + x`, that the props of the map with the property cover. */
export function propCellsWhere(map: GridMap, property: 'blocksMove' | 'blocksSight'): Set<number> {
  const indices = new Set<number>();
  for (const box of propBoxesWhere(map, property)) {
    for (let y = box.y; y < box.y + box.height; y++) {
      for (let x = box.x; x < box.x + box.width; x++) indices.add(y * map.width + x);
    }
  }
  return indices;
}
