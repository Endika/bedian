import { expect, test } from 'vitest';
import { NO_INSET } from '../../../src/application/board/editor/viewport';
import { barInset } from '../../../src/ui/board/stage/barInset';

const stage = (bar: { top: number; bottom: number } | null) => {
  const box = document.createElement('div');
  box.getBoundingClientRect = () => ({ top: 60, height: 700 }) as DOMRect;
  if (bar) {
    const child = document.createElement('div');
    child.className = 'table-board-bar';
    child.getBoundingClientRect = () => bar as DOMRect;
    box.append(child);
  }
  return box;
};

test('the map fits below the bar, unless the bar is at the foot or is not there', () => {
  expect(barInset(stage({ top: 76, bottom: 190 }))).toStrictEqual({ ...NO_INSET, top: 130 });
  expect(barInset(stage({ top: 700, bottom: 760 }))).toStrictEqual(NO_INSET);
  expect(barInset(stage(null))).toStrictEqual(NO_INSET);
  expect(barInset(null)).toStrictEqual(NO_INSET);
});
