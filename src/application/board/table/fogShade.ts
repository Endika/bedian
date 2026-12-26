import type { Cell } from '../../../domain/board/edges';
import type { FogCellState } from '../../../domain/board/fog/FogMemory';

export const FOG_ALPHA: Readonly<Record<FogCellState, number>> = {
  unexplored: 255,
  explored: 90,
  visible: 0,
};

/** Faint: the game master sees all and only needs to tell what the party sees. */
export const GM_FOG_ALPHA: Readonly<Record<FogCellState, number>> = {
  unexplored: 110,
  explored: 60,
  visible: 0,
};

export type FogShade = {
  width: number;
  height: number;
  alpha: Uint8ClampedArray;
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

export const isClearCell = (shade: FogShade, { x, y }: Cell): boolean =>
  shade.alpha[y * shade.width + x] === 0;
