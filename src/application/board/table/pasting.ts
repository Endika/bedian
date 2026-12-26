import type { Cell } from '../../../domain/board/edges';
import { clampCorner, type Formation } from '../../../domain/board/formation';
import type { GridMap } from '../../../domain/board/GridMap';
import type { Size, View } from '../editor/viewport';
import { cellUnder } from './cellAt';

export type Pasting = { formation: Formation; corner: Cell };

export type PastingAction =
  | { type: 'start'; formation: Formation; view: View; screen: Size; map: GridMap }
  | { type: 'step'; step: { dx: number; dy: number }; map: GridMap }
  | { type: 'pick'; cell: Cell; map: GridMap };

/** Starts in the middle of the screen; the formation stays on the map when it fits. */
export function pastingReducer(state: Pasting | null, action: PastingAction): Pasting | null {
  switch (action.type) {
    case 'start': {
      const { formation, view, screen, map } = action;
      const middle = cellUnder(view, { x: 0, y: 0 }, { x: screen.width / 2, y: screen.height / 2 });
      return { formation, corner: clampCorner(middle, formation, map) };
    }
    case 'step':
      return (
        state && {
          ...state,
          corner: clampCorner(
            { x: state.corner.x + action.step.dx, y: state.corner.y + action.step.dy },
            state.formation,
            action.map,
          ),
        }
      );
    case 'pick':
      return state && { ...state, corner: clampCorner(action.cell, state.formation, action.map) };
  }
}
