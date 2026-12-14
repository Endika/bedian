import type { MenuStep } from './tokenMenu';

/** The menu of a token that is open and the step it is at; null when no menu is open. */
export type MenuState = { tokenId: string; step: MenuStep } | null;

export type MenuAction =
  | { type: 'open'; tokenId: string }
  | { type: 'go'; step: MenuStep }
  | { type: 'back' }
  | { type: 'close' };

/**
 * Where the menu goes next. It opens at its first step; Escape goes back to that step from any other and
 * closes the menu from it; going to a step with no menu open changes nothing.
 */
export function menuReducer(state: MenuState, action: MenuAction): MenuState {
  switch (action.type) {
    case 'open':
      return { tokenId: action.tokenId, step: 'root' };
    case 'go':
      return state && { ...state, step: action.step };
    case 'back':
      return state && state.step !== 'root' ? { ...state, step: 'root' } : null;
    case 'close':
      return null;
  }
}
