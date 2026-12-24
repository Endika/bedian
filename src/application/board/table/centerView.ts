import { BASE_CELL_PX, fitView, keepInReach, type Size, type View } from '../editor/viewport';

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

// Stryker disable next-line EqualityOperator: only two orientations are compared, so the negated test (<=) compares the same
const isPortrait = (screen: Size): boolean => screen.height > screen.width;

/**
 * Where the table starts for whoever has a token on it or a small screen, and starts again when it turns or changes width: the whole
 * map when it shows with cells of a readable size or there is no token to look at, and otherwise the
 * token in the middle of the screen at that size. A change of height alone (the bar of a phone
 * browser hides and shows) is left to the view the person has, so null is answered for it.
 */
export function startView(
  map: Size,
  token: Parameters<typeof centerOn>[1] | null,
  screen: Size,
  before: Size | null,
): View | null {
  if (before && before.width === screen.width && isPortrait(before) === isPortrait(screen)) {
    return null;
  }
  const whole = fitView(map, screen);
  if (token === null || whole.cellPx >= BASE_CELL_PX) return whole;
  return keepInReach(centerOn({ cellPx: BASE_CELL_PX, x: 0, y: 0 }, token, screen), map, screen);
}
