import { describe, expect, test } from 'vitest';
import {
  MENU_WIDTH,
  menuHeight,
  menuPosition,
} from '../../../../src/application/board/table/menuPosition';

const stage = { width: 800, height: 600 };
const menu = { width: MENU_WIDTH, height: 200 };
const box = (x: number, y: number, side = 40) => ({ x, y, width: side, height: side });

describe('the height of a menu', () => {
  test('is the entries of 44 pixels and the padding of 8 on each side', () => {
    expect(menuHeight(4)).toBe(192);
    expect(menuHeight(0)).toBe(16);
  });
});

describe('where a menu opens', () => {
  test('is to the right of the token, level with its top', () => {
    expect(menuPosition(box(100, 100), menu, stage)).toStrictEqual({ left: 140, top: 100 });
  });

  test('is to the left of the token when it does not fit on the right', () => {
    expect(menuPosition(box(600, 100), menu, stage)).toStrictEqual({ left: 376, top: 100 });
  });

  test('stays on the right while it fits with its margin to spare', () => {
    expect(menuPosition(box(528, 100), menu, stage)).toStrictEqual({ left: 568, top: 100 });
    expect(menuPosition(box(529, 100), menu, stage)).toStrictEqual({ left: 305, top: 100 });
  });

  test('has its bottom against the token when it does not fit below', () => {
    expect(menuPosition(box(100, 500), menu, stage)).toStrictEqual({ left: 140, top: 340 });
  });

  test('stays level with the top while it fits with its margin to spare', () => {
    expect(menuPosition(box(100, 392), menu, stage)).toStrictEqual({ left: 140, top: 392 });
    expect(menuPosition(box(100, 393), menu, stage)).toStrictEqual({ left: 140, top: 233 });
  });

  test('is kept inside the stage when there is room neither side', () => {
    const narrow = { width: 273, height: 562 };
    expect(menuPosition(box(300, 100), menu, narrow)).toStrictEqual({ left: 41, top: 100 });
    expect(menuPosition(box(120, 100), menu, narrow)).toStrictEqual({ left: 8, top: 100 });
    expect(menuPosition(box(-50, 100), menu, narrow)).toStrictEqual({ left: 8, top: 100 });
  });

  test('is kept above the bottom of a short stage, with its margin', () => {
    const short = { width: 800, height: 300 };
    expect(menuPosition(box(100, 280, 30), menu, short)).toStrictEqual({ left: 130, top: 92 });
  });

  test('is kept inside the stage from the top too', () => {
    expect(menuPosition(box(100, -80), menu, stage)).toStrictEqual({ left: 140, top: 8 });
  });
});
