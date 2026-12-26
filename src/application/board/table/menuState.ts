import type { MenuStep } from './tokenMenu';

export type MenuState = { tokenId: string; step: MenuStep } | null;

export type MenuAction =
  | { type: 'open'; tokenId: string }
  | { type: 'go'; step: MenuStep }
  | { type: 'back' }
  | { type: 'close' };

/** Escape goes back to the first step, and closes from it. */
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
