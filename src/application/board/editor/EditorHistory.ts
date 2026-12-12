import type { GridMap } from '../../../domain/board/GridMap';

/** How many steps can be undone. */
export const HISTORY_LIMIT = 200;

export type EditorHistory = {
  readonly past: readonly GridMap[];
  readonly present: GridMap;
  readonly future: readonly GridMap[];
};

export const startHistory = (map: GridMap): EditorHistory => ({
  past: [],
  present: map,
  future: [],
});

/** Makes `next` the present, forgetting what was undone. A command that changed nothing (the same map) leaves the history as it is. */
export function commit(history: EditorHistory, next: GridMap): EditorHistory {
  if (next === history.present) return history;
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
  };
}

export function undo(history: EditorHistory): EditorHistory {
  const previous = history.past.at(-1);
  if (previous === undefined) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redo(history: EditorHistory): EditorHistory {
  const [next, ...rest] = history.future;
  if (next === undefined) return history;
  return { past: [...history.past, history.present], present: next, future: rest };
}

export const canUndo = (history: EditorHistory): boolean => history.past.length > 0;
export const canRedo = (history: EditorHistory): boolean => history.future.length > 0;
