import { type Inset, NO_INSET } from '../../../application/board/editor/viewport';

/** The room the bar takes from the board; none where it lies at the foot, outside the map. */
export function barInset(stage: HTMLElement | null): Inset {
  const bar = stage?.querySelector('.table-board-bar')?.getBoundingClientRect();
  if (!stage || !bar) return NO_INSET;
  const box = stage.getBoundingClientRect();
  const atTheTop = bar.top - box.top < box.height / 2;
  return atTheTop ? { ...NO_INSET, top: bar.bottom - box.top } : NO_INSET;
}
