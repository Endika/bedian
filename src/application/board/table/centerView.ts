import type { Size, View } from '../editor/viewport';

/**
 * The view that puts the middle of a token (its top left cell and its side in cells) in the middle of
 * the screen, as zoomed as it is. Where the token stands is on the map, so the map stays in reach.
 */
export function centerOn(
  view: View,
  token: { x: number; y: number; size: number },
  screen: Size,
): View {
  const middle = (cell: number) => (cell + token.size / 2) * view.cellPx;
  return {
    cellPx: view.cellPx,
    x: screen.width / 2 - middle(token.x),
    y: screen.height / 2 - middle(token.y),
  };
}
