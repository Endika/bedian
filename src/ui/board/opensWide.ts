const QUERY = '(min-width: 64rem)';

/** Whether the screen is wide enough for the panels of the table to open by themselves. */
export function opensWide(): boolean {
  return typeof window.matchMedia !== 'function' || window.matchMedia(QUERY).matches;
}
