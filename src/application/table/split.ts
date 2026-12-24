/** How a screen with no room for the board and the chat side by side shares its height between them. */
export type Split = 'board' | 'half' | 'panel';

export type Push = 'up' | 'down' | 'tap';

const PUSHED: Readonly<Record<Split, Readonly<Record<Push, Split>>>> = {
  board: { up: 'half', down: 'board', tap: 'half' },
  half: { up: 'panel', down: 'board', tap: 'panel' },
  panel: { up: 'panel', down: 'half', tap: 'board' },
};

/** What a tap gives, in the words of the button. */
export const SPLIT_LABELS: Readonly<Record<Split, string>> = {
  board: 'Ver el mapa y el chat',
  half: 'Agrandar el chat',
  panel: 'Agrandar el mapa',
};

const DRAG_PX = 24;

export const pushedTo = (split: Split, push: Push): Split => PUSHED[split][push];

/** The push of a finger that has gone this far down, or null when it has not moved enough to be one. */
export function pushOf(downPx: number): Push | null {
  if (Math.abs(downPx) < DRAG_PX) return null;
  return downPx < 0 ? 'up' : 'down';
}
