import type { Cell } from '../../../domain/board/edges';
import { clampCorner, type Formation } from '../../../domain/board/formation';
import type { GridMap } from '../../../domain/board/GridMap';
import type { Size, View } from '../editor/viewport';
import { cellUnder } from './cellAt';

/** A formation being pasted with the keyboard or a touch: the cell its corner would take, until it is confirmed. */
export type Pasting = { formation: Formation; corner: Cell };

export type PastingAction =
  | { type: 'start'; formation: Formation; view: View; screen: Size; map: GridMap }
  | { type: 'step'; step: { dx: number; dy: number }; map: GridMap }
  | { type: 'pick'; cell: Cell; map: GridMap };

/**
 * Where pasting goes next. It starts in the middle of what is on screen; a step or a pick moves the corner,
 * kept where the whole formation lies on the map when the map is big enough; with nothing being pasted a
 * step or a pick change nothing.
 */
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
