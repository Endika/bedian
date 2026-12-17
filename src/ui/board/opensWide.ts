const QUERY = '(min-width: 90rem)';

/** Whether the board has room, beside the chat, for the panels of the table to open by themselves. */
export function opensWide(): boolean {
  return typeof window.matchMedia !== 'function' || window.matchMedia(QUERY).matches;
}

const NARROW = '(max-width: 40rem)';

/** Whether the screen is one of a phone, where the bar of the table is cut down and the map opens on the own token. */
export function isNarrow(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(NARROW).matches;
}
