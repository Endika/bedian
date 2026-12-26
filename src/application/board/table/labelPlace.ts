import type { Size } from '../editor/viewport';

export type Box = { x: number; y: number; width: number; height: number };

export const LABEL_GAP = 6;

/**
 * Screen pixels. Above, or below without room; inside the screen; covers the box only when neither
 * fits.
 */
export function placeLabel(by: Box, size: Size, screen: Size): { x: number; y: number } {
  const above = by.y - size.height - LABEL_GAP;
  const below = by.y + by.height + LABEL_GAP;
  const y = above >= LABEL_GAP ? above : below;
  const reach = (limit: number, extent: number) => Math.max(LABEL_GAP, Math.min(limit, extent));
  return {
    x: reach(by.x, screen.width - size.width - LABEL_GAP),
    y: reach(y, screen.height - size.height - LABEL_GAP),
  };
}
