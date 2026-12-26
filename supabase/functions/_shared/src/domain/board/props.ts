// Generated from src/domain/board/props.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import { type GridMap, MAX_PROPS, type PlacedProp } from './GridMap.ts';
import { type PropDefinition, propById } from './propCatalog.ts';

export function turnedSize(
  definition: Pick<PropDefinition, 'width' | 'height'>,
  rotation: PlacedProp['rotation'],
): { width: number; height: number } {
  const sideways = rotation === 90 || rotation === 270;
  return sideways
    ? { width: definition.height, height: definition.width }
    : { width: definition.width, height: definition.height };
}

export const propsOf = (map: Pick<GridMap, 'props'>): readonly PlacedProp[] => map.props ?? [];

export type Box = { x: number; y: number; width: number; height: number };

export function boxCells(box: Box): Cell[] {
  const cells: Cell[] = [];
  for (let y = box.y; y < box.y + box.height; y++) {
    for (let x = box.x; x < box.x + box.width; x++) cells.push({ x, y });
  }
  return cells;
}

export function propBox(prop: Pick<PlacedProp, 'propId' | 'x' | 'y' | 'rotation'>): Box | null {
  const definition = propById(prop.propId);
  return definition ? { x: prop.x, y: prop.y, ...turnedSize(definition, prop.rotation) } : null;
}

export function propCells(prop: Pick<PlacedProp, 'propId' | 'x' | 'y' | 'rotation'>): Cell[] {
  const box = propBox(prop);
  return box ? boxCells(box) : [];
}

/**
 * Seen or remembered, any cell of it: furniture does not move, so a room left behind keeps its
 * look. `known` takes a cell index.
 */
export const isPropKnown = (
  prop: Pick<PlacedProp, 'propId' | 'x' | 'y' | 'rotation'>,
  width: number,
  known: (index: number) => boolean,
): boolean => propCells(prop).some(({ x, y }) => known(y * width + x));

export function propBoxesWhere(
  map: Pick<GridMap, 'props'>,
  property: 'blocksMove' | 'blocksSight',
): Box[] {
  return propsOf(map).flatMap((prop) => {
    const box = propBox(prop);
    return box && (propById(prop.propId) as PropDefinition)[property] ? [box] : [];
  });
}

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
 * Checked in the order of the returned reasons. `taken` holds the indices `y * width + x` already
 * covered by other props.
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

export function propPlacementProblem(
  map: GridMap,
  prop: Pick<PlacedProp, 'propId' | 'x' | 'y' | 'rotation'>,
  except?: string,
): PropProblem | null {
  const others = propsOf(map).filter((placed) => placed.id !== except);
  if (others.length >= MAX_PROPS) return 'too_many';
  return propProblem(prop, map, coveredCells(others, map.width));
}
