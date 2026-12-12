import type { Cell } from './edges';
import type { GridMap, Light } from './GridMap';

/** The cell a light stands on: that of the token that carries it (its top left cell), or its own when it is fixed. */
export function lightCell(map: GridMap, light: Light): Cell {
  const carrier =
    light.tokenId === null ? undefined : map.tokens.find((t) => t.id === light.tokenId);
  return carrier ? { x: carrier.x, y: carrier.y } : { x: light.x, y: light.y };
}
