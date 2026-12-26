const QUERY = '(min-width: 90rem)';

/** Whether the panels may open by themselves beside the chat. */
export function opensWide(): boolean {
  return typeof window.matchMedia !== 'function' || window.matchMedia(QUERY).matches;
}

const NARROW = '(max-width: 40rem)';

/** A phone screen. */
export function isNarrow(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(NARROW).matches;
}
