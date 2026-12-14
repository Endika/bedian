import type { Size } from '../editor/viewport';

export type Box = { x: number; y: number; width: number; height: number };

/** The air kept between a label and what it names, or the edge of the screen. */
export const LABEL_GAP = 6;

/**
 * Where a label of `size` goes by a box on the screen, all in screen pixels: above it, left aligned,
 * or below when there is no room above, and always inside the screen. It never covers the box unless
 * the screen has no room for both.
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
