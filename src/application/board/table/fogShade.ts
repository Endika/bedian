import type { Cell } from '../../../domain/board/edges';
import type { FogCellState } from '../../../domain/board/fog/FogMemory';

/** How much the fog covers a cell, from 0 (clear) to 255 (black): the unexplored is black, the remembered is dimmed. */
export const FOG_ALPHA: Readonly<Record<FogCellState, number>> = {
  unexplored: 255,
  explored: 150,
  visible: 0,
};

/** The same fog as the game master sees it: faint, because they see all of the board and only need to tell what the party sees. */
export const GM_FOG_ALPHA: Readonly<Record<FogCellState, number>> = {
  unexplored: 110,
  explored: 60,
  visible: 0,
};

/** The fog over a map, one value per cell by `y * width + x`; the screen softens its edges. */
export type FogShade = { width: number; height: number; alpha: Uint8ClampedArray };

export function fogShadeOf(
  states: readonly FogCellState[],
  width: number,
  height: number,
  alphas: Readonly<Record<FogCellState, number>> = FOG_ALPHA,
): FogShade {
  return { width, height, alpha: Uint8ClampedArray.from(states, (state) => alphas[state]) };
}

/** Whether the fog leaves the cell clear: what is drawn over the fog, such as the mark of a light, goes only there. */
export const isClearCell = (shade: FogShade, { x, y }: Cell): boolean =>
  shade.alpha[y * shade.width + x] === 0;
