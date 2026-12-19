// Generated from src/domain/board/props.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import { type GridMap, MAX_PROPS, type PlacedProp } from './GridMap.ts';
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

/** Every cell of a rectangle, row by row. */
export function boxCells(box: Box): Cell[] {
  const cells: Cell[] = [];
  for (let y = box.y; y < box.y + box.height; y++) {
    for (let x = box.x; x < box.x + box.width; x++) cells.push({ x, y });
  }
  return cells;
}

/** The rectangle of cells a prop covers; null when its catalogue id is unknown. */
export function propBox(prop: Pick<PlacedProp, 'propId' | 'x' | 'y' | 'rotation'>): Box | null {
  const definition = propById(prop.propId);
  return definition ? { x: prop.x, y: prop.y, ...turnedSize(definition, prop.rotation) } : null;
}

/** Every cell a prop covers, row by row; none when its catalogue id is unknown. */
export function propCells(prop: Pick<PlacedProp, 'propId' | 'x' | 'y' | 'rotation'>): Cell[] {
  const box = propBox(prop);
  return box ? boxCells(box) : [];
}

/**
 * Whether the party knows the prop: it has seen or remembers any cell it covers, as `known` tells by
 * the index of the cell. Furniture does not move, so a room left behind keeps its look.
 */
export const isPropKnown = (
  prop: Pick<PlacedProp, 'propId' | 'x' | 'y' | 'rotation'>,
  width: number,
  known: (index: number) => boolean,
): boolean => propCells(prop).some(({ x, y }) => known(y * width + x));

/** The rectangles of the props of the map that have the property. */
export function propBoxesWhere(
  map: Pick<GridMap, 'props'>,
  property: 'blocksMove' | 'blocksSight',
): Box[] {
  return propsOf(map).flatMap((prop) => {
    const box = propBox(prop);
    return box && (propById(prop.propId) as PropDefinition)[property] ? [box] : [];
  });
}

/** The cells, as indices `y * width + x`, that the props of the map with the property cover. */
export function propCellsWhere(
  map: Pick<GridMap, 'props' | 'width'>,
  property: 'blocksMove' | 'blocksSight',
): Set<number> {
  const indices = new Set<number>();
  for (const box of propBoxesWhere(map, property)) {
    for (let y = box.y; y < box.y + box.height; y++) {
      for (let x = box.x; x < box.x + box.width; x++) indices.add(y * map.width + x);
    }
  }
  return indices;
}

export type PropProblem = 'unknown' | 'out_of_bounds' | 'overlap' | 'too_many';

/**
 * Why a prop cannot lie where it is asked to, in the order the rules are checked, or null when it can:
 * `taken` holds the cells, as indices `y * width + x`, that other props already cover.
 */
export function propProblem(
  prop: Pick<PlacedProp, 'propId' | 'x' | 'y' | 'rotation'>,
  size: { width: number; height: number },
  taken: ReadonlySet<number>,
): Exclude<PropProblem, 'too_many'> | null {
  const box = propBox(prop);
  if (box === null) return 'unknown';
  if (
    !Number.isInteger(box.x) ||
    !Number.isInteger(box.y) ||
    box.x < 0 ||
    box.y < 0 ||
    box.x + box.width > size.width ||
    box.y + box.height > size.height
  ) {
    return 'out_of_bounds';
  }
  for (let y = box.y; y < box.y + box.height; y++) {
    for (let x = box.x; x < box.x + box.width; x++) {
      if (taken.has(y * size.width + x)) return 'overlap';
    }
  }
  return null;
}

/** The cells, as indices `y * width + x`, that the props cover, leaving out the one with id `except`. */
export function coveredCells(
  props: readonly PlacedProp[],
  width: number,
  except?: string,
): Set<number> {
  const covered = new Set<number>();
  for (const prop of props) {
    if (prop.id === except) continue;
    for (const { x, y } of propCells(prop)) covered.add(y * width + x);
  }
  return covered;
}

/** Whether a prop of the catalogue fits where it is asked to on the map, and if not, why; `except` is a prop that is leaving its place. */
export function propPlacementProblem(
  map: GridMap,
  prop: Pick<PlacedProp, 'propId' | 'x' | 'y' | 'rotation'>,
  except?: string,
): PropProblem | null {
  const others = propsOf(map).filter((placed) => placed.id !== except);
  if (others.length >= MAX_PROPS) return 'too_many';
  return propProblem(prop, map, coveredCells(others, map.width));
}
