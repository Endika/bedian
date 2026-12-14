import type { Point } from '../editor/snapToEdge';

/** How long a finger or a button stays down on a token to open its menu, in milliseconds. */
export const HOLD_MS = 500;

/** How far, in pixels, the pointer may drift while held and still be a hold. */
export const HOLD_SLOP_PX = 6;

/** Whether the pointer has left the spot it was pressed at by more than the slop. */
export const movedBeyondSlop = (from: Point, to: Point): boolean =>
  Math.hypot(to.x - from.x, to.y - from.y) > HOLD_SLOP_PX;

/** Only a finger or a pen holds to open the menu; the mouse has its right button. */
export const holdsForMenu = (pointerType: string): boolean =>
  pointerType === 'touch' || pointerType === 'pen';
