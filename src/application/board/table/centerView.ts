import {
  BASE_CELL_PX,
  fitView,
  type Inset,
  keepInReach,
  NO_INSET,
  type Size,
  type View,
} from '../editor/viewport';

/** `token` position is top left cell and side in cells; zoom unchanged. */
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
 * Used again on rotation or width change. Null for a height-only change (a phone's browser bar).
 */
export function startView(
  map: Size,
  token: Parameters<typeof centerOn>[1] | null,
  screen: Size,
  before: Size | null,
  inset: Inset = NO_INSET,
): View | null {
  if (before && before.width === screen.width && isPortrait(before) === isPortrait(screen)) {
    return null;
  }
  const whole = fitView(map, screen, inset);
  if (token === null || whole.cellPx >= BASE_CELL_PX) return whole;
  return keepInReach(centerOn({ cellPx: BASE_CELL_PX, x: 0, y: 0 }, token, screen), map, screen);
}

const EDGE_CELLS = 1;

/**
 * Null when already in sight or there is no screen: the view moves only if the token would be
 * missed.
 */
export function bringIntoView(
  view: View,
  token: { x: number; y: number; size: number },
  map: Size,
  screen: Size,
): View | null {
  if (screen.width === 0) return null;
  const shows = (cell: number, offset: number, length: number) =>
    offset + (cell - EDGE_CELLS) * view.cellPx >= 0 &&
    offset + (cell + token.size + EDGE_CELLS) * view.cellPx <= length;
  if (shows(token.x, view.x, screen.width) && shows(token.y, view.y, screen.height)) return null;
  return keepInReach(centerOn(view, token, screen), map, screen);
}
