import type { Cell } from '../../../domain/board/edges';
import type { FogCellState } from '../../../domain/board/fog/FogMemory';

/** How much the fog covers a cell, from 0 (clear) to 255 (black): the unexplored is black, the remembered is dimmed. */
export const FOG_ALPHA: Readonly<Record<FogCellState, number>> = {
  unexplored: 255,
  explored: 90,
  visible: 0,
};

/** The same fog as the game master sees it: faint, because they see all of the board and only need to tell what the party sees. */
export const GM_FOG_ALPHA: Readonly<Record<FogCellState, number>> = {
  unexplored: 110,
  explored: 60,
  visible: 0,
};

/** The fog over a map, one value per cell by `y * width + x`; the screen softens its edges. */
export type FogShade = {
  width: number;
  height: number;
  alpha: Uint8ClampedArray;
  /** 1 where the cell is remembered (explored, out of sight), which the screen veils with its own colour. */
  memory: Uint8Array;
};

export function fogShadeOf(
  states: readonly FogCellState[],
  width: number,
  height: number,
  alphas: Readonly<Record<FogCellState, number>> = FOG_ALPHA,
): FogShade {
  return {
    width,
    height,
    alpha: Uint8ClampedArray.from(states, (state) => alphas[state]),
    memory: Uint8Array.from(states, (state) => (state === 'explored' ? 1 : 0)),
  };
}

/** Whether the fog leaves the cell clear: what is drawn over the fog, such as the mark of a light, goes only there. */
export const isClearCell = (shade: FogShade, { x, y }: Cell): boolean =>
  shade.alpha[y * shade.width + x] === 0;
