import { type Cell, edgeBetween } from '../../../domain/board/edges';
import {
  type Edge,
  type GridMap,
  type Material,
  RULE_OF_MATERIAL,
  type Terrain,
} from '../../../domain/board/GridMap';
import { brushCells } from '../ambience/AmbienceLayer';

export const MATERIAL_LABELS: Readonly<Record<Material, string>> = {
  stone: 'Piedra',
  cobble: 'Adoquín',
  dirt: 'Tierra',
  grass: 'Hierba',
  sand: 'Arena',
  wood: 'Madera',
  carpet: 'Alfombra',
  cave: 'Roca de cueva',
  mud: 'Barro',
  ice: 'Hielo',
  snow: 'Nieve',
  shallow: 'Agua poco profunda',
  deep: 'Agua profunda',
  lava: 'Lava',
};

/** What the floor tool puts on a cell: a material, or none to go back to the plain ground of the terrain. */
export type FloorChoice = Material | null;

/** A cell without material has no rule of its own to take away: the lookup finds nothing and the terrain stays. */
const terrainAfterRemoving = (material: Material | null, terrain: Terrain): Terrain =>
  RULE_OF_MATERIAL[material as Material] === terrain ? 'normal' : terrain;

/**
 * The map with `choice` on the cells. A material also sets the rule it brings (mud is difficult, lava
 * cannot be crossed), which the terrain tool can change afterwards; none takes away the rule of the
 * material it removes, but only when the cell still has that rule: a terrain set by hand stays.
 * The same map when nothing would change.
 */
export function setFloor(map: GridMap, cells: readonly number[], choice: FloorChoice): GridMap {
  const floor = map.floor.slice();
  const terrain = map.terrain.slice();
  let changed = false;
  for (const cell of cells) {
    const rule =
      choice === null
        ? terrainAfterRemoving(floor[cell] as Material | null, terrain[cell] as Terrain)
        : RULE_OF_MATERIAL[choice];
    if (floor[cell] === choice && terrain[cell] === rule) continue;
    floor[cell] = choice;
    terrain[cell] = rule as (typeof terrain)[number];
    changed = true;
  }
  return changed ? { ...map, floor, terrain } : map;
}

/** Paints the square of `brush` by `brush` cells centred on `cell`. */
export const paintFloor = (map: GridMap, cell: Cell, choice: FloorChoice, brush: number): GridMap =>
  setFloor(map, brushCells(map, cell, brush), choice);

/**
 * The cells that join `cell` with the same floor and the same terrain without crossing a wall, a door
 * or a window: the room it is in, or the whole open ground when nothing closes it. A pillar or a pool
 * in the middle is left alone, as its rule would otherwise be rewritten by the fill.
 */
export function connectedFloor(map: GridMap, cell: Cell): number[] {
  const { width, height } = map;
  const start = cell.y * width + cell.x;
  const wanted = map.floor[start];
  const terrain = map.terrain[start];
  const seen = new Set<number>([start]);
  const queue = [start];
  for (const here of queue) {
    const x = here % width;
    const y = Math.floor(here / width);
    const sides = [
      { x: x + 1, y },
      { x: x - 1, y },
      { x, y: y + 1 },
      { x, y: y - 1 },
    ];
    for (const next of sides) {
      const address = edgeBetween(width, height, { x, y }, next);
      if (!address || (map.edges[address.axis][address.index] as Edge).kind !== 'none') continue;
      const index = next.y * width + next.x;
      if (seen.has(index) || map.floor[index] !== wanted || map.terrain[index] !== terrain)
        continue;
      seen.add(index);
      queue.push(index);
    }
  }
  return queue;
}

/** Paints with `choice` all the floor that joins `cell`, as a bucket would; the same map when the cell is outside. */
export function fillFloor(map: GridMap, cell: Cell, choice: FloorChoice): GridMap {
  const inside = cell.x >= 0 && cell.y >= 0 && cell.x < map.width && cell.y < map.height;
  return Number.isInteger(cell.x) && Number.isInteger(cell.y) && inside
    ? setFloor(map, connectedFloor(map, cell), choice)
    : map;
}
