import type { Cell } from './edges';
import type { GridMap, Light } from './GridMap';

export function lightCell(map: GridMap, light: Light): Cell {
  const carrier = map.tokens.find((t) => t.id === light.tokenId);
  return carrier ? { x: carrier.x, y: carrier.y } : { x: light.x, y: light.y };
}
