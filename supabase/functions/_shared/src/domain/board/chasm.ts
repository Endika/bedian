// Generated from src/domain/board/chasm.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Footprint } from './distance.ts';
import { footprintCells } from './footprint.ts';
import type { GridMap } from './GridMap.ts';

/** Every chasm is this deep: a die for each 10 feet. */
export const CHASM_FEET = 30;
export const CHASM_DICE = '3d6';

/** Nothing under any part of it: at the edge it holds on. */
export const isOverChasm = (map: Pick<GridMap, 'width' | 'floor'>, token: Footprint): boolean =>
  footprintCells(token).every(({ x, y }) => map.floor[y * map.width + x] === 'chasm');

/** Nobody walks into a chasm, but anybody can be sent there. */
export const withOpenChasms = (map: GridMap): GridMap => ({
  ...map,
  terrain: map.terrain.map((one, cell) => (map.floor[cell] === 'chasm' ? 'normal' : one)),
});
