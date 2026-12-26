import type { Point } from '../editor/snapToEdge';

export const HOLD_MS = 500;

export const HOLD_SLOP_PX = 6;

export const movedBeyondSlop = (from: Point, to: Point): boolean =>
  Math.hypot(to.x - from.x, to.y - from.y) > HOLD_SLOP_PX;

export const holdsForMenu = (pointerType: string): boolean =>
  pointerType === 'touch' || pointerType === 'pen';
