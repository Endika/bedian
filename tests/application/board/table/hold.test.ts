import { expect, test } from 'vitest';
import {
  HOLD_MS,
  HOLD_SLOP_PX,
  holdsForMenu,
  movedBeyondSlop,
} from '../../../../src/application/board/table/hold';

test('a hold is half a second and a drift of six pixels', () => {
  expect(HOLD_MS).toBe(500);
  expect(HOLD_SLOP_PX).toBe(6);
});

test('the pointer has moved beyond the slop only past six pixels, in any direction', () => {
  const from = { x: 10, y: 10 };
  expect(movedBeyondSlop(from, { x: 16, y: 10 })).toBe(false);
  expect(movedBeyondSlop(from, { x: 17, y: 10 })).toBe(true);
  expect(movedBeyondSlop(from, { x: 10, y: 3 })).toBe(true);
  expect(movedBeyondSlop(from, { x: 10, y: 4 })).toBe(false);
  expect(movedBeyondSlop(from, { x: 14, y: 14 })).toBe(false);
  expect(movedBeyondSlop(from, { x: 15, y: 15 })).toBe(true);
});

test('only a finger or a pen holds for the menu, not the mouse', () => {
  expect(holdsForMenu('touch')).toBe(true);
  expect(holdsForMenu('pen')).toBe(true);
  expect(holdsForMenu('mouse')).toBe(false);
  expect(holdsForMenu('')).toBe(false);
});
