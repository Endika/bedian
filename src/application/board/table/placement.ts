import type { Cell } from '../../../domain/board/edges';
import type { GridMap } from '../../../domain/board/GridMap';
import type { Size, View } from '../editor/viewport';
import { cellUnder } from './cellAt';
import { clampCell, type NewPiece } from './pieces';

/** A piece being placed with the keyboard or a touch: the cell it would take, until it is confirmed. */
export type Placing = { piece: NewPiece; cell: Cell };

export type PlacingAction =
  | { type: 'start'; piece: NewPiece; view: View; screen: Size; map: GridMap }
  | { type: 'step'; step: { dx: number; dy: number }; map: GridMap }
  | { type: 'pick'; cell: Cell; map: GridMap }
  | { type: 'cancel' };

/**
 * Where placing a piece goes next. It starts in the middle of what is on screen, kept on the map; a step
 * or a pick keeps the piece whole on the map; with nothing being placed a step or a pick change nothing.
 */
export function placingReducer(state: Placing | null, action: PlacingAction): Placing | null {
  switch (action.type) {
    case 'start': {
      const { piece, view, screen, map } = action;
      const middle = cellUnder(view, { x: 0, y: 0 }, { x: screen.width / 2, y: screen.height / 2 });
      return { piece, cell: clampCell(middle, piece, map) };
    }
    case 'step':
      return (
        state && {
          ...state,
          cell: clampCell(
            { x: state.cell.x + action.step.dx, y: state.cell.y + action.step.dy },
            state.piece,
            action.map,
          ),
        }
      );
    case 'pick':
      return state && { ...state, cell: clampCell(action.cell, state.piece, action.map) };
    case 'cancel':
      return null;
  }
}

export type PlacingKey =
  | { type: 'step'; step: { dx: number; dy: number } }
  | { type: 'confirm' }
  | { type: 'cancel' };

const ARROWS: ReadonlyMap<string, { dx: number; dy: number }> = new Map([
  ['ArrowUp', { dx: 0, dy: -1 }],
  ['ArrowDown', { dx: 0, dy: 1 }],
  ['ArrowLeft', { dx: -1, dy: 0 }],
  ['ArrowRight', { dx: 1, dy: 0 }],
]);

/** What a key does to a piece being placed, or null for a key it leaves alone. */
export function placingKey(key: string): PlacingKey | null {
  const step = ARROWS.get(key);
  if (step) return { type: 'step', step };
  if (key === 'Enter') return { type: 'confirm' };
  return key === 'Escape' ? { type: 'cancel' } : null;
}
