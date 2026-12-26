// Generated from src/domain/board/lights.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import type { GridMap, Light } from './GridMap.ts';

export function lightCell(map: GridMap, light: Light): Cell {
  const carrier = map.tokens.find((t) => t.id === light.tokenId);
  return carrier ? { x: carrier.x, y: carrier.y } : { x: light.x, y: light.y };
}
