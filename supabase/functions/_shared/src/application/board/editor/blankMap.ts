// Generated from src/application/board/editor/blankMap.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { emptyEdges } from '../../../domain/board/edges.ts';
import { CELL_FEET, type GridMap } from '../../../domain/board/GridMap.ts';

const DEFAULT_CELL_PX = 64;

/** A plain map on a smooth grid: no walls, normal terrain, no material, nothing on it, with fog. */
export function blankMap(width: number, height: number): GridMap {
  return {
    width,
    height,
    cellFeet: CELL_FEET,
    grid: { cellPx: DEFAULT_CELL_PX, offsetX: 0, offsetY: 0 },
    gridShown: true,
    wallsShown: true,
    edges: emptyEdges(width, height),
    terrain: Array.from({ length: width * height }, () => 'normal'),
    diagonals: Array.from({ length: width * height }, () => 'none'),
    floor: Array.from({ length: width * height }, () => null),
    zones: [],
    lights: [],
    tokens: [],
    ambience: [],
    ambientLight: 'dim',
    background: null,
    fog: true,
  };
}
