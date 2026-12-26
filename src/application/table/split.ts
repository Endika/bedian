export type Split = 'board' | 'half' | 'panel';

export type Push = 'up' | 'down' | 'tap';

const PUSHED: Readonly<Record<Split, Readonly<Record<Push, Split>>>> = {
  board: { up: 'half', down: 'board', tap: 'half' },
  half: { up: 'panel', down: 'board', tap: 'panel' },
  panel: { up: 'panel', down: 'half', tap: 'board' },
};

export const SPLIT_LABELS: Readonly<Record<Split, string>> = {
  board: 'Ver el mapa y el chat',
  half: 'Agrandar el chat',
  panel: 'Agrandar el mapa',
};

const DRAG_PX = 24;

export const pushedTo = (split: Split, push: Push): Split => PUSHED[split][push];

export function pushOf(downPx: number): Push | null {
  if (downPx <= -DRAG_PX) return 'up';
  return downPx >= DRAG_PX ? 'down' : null;
}
