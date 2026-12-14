import { describe, expect, test } from 'vitest';
import { LABEL_GAP, placeLabel } from '../../../../src/application/board/table/labelPlace';

const screen = { width: 400, height: 300 };
const size = { width: 100, height: 24 };

describe('placing a label by a box', () => {
  test('goes above it, aligned to its left edge', () => {
    expect(placeLabel({ x: 150, y: 100, width: 40, height: 40 }, size, screen)).toStrictEqual({
      x: 150,
      y: 100 - 24 - LABEL_GAP,
    });
  });

  test('goes below when there is no room above, to the exact pixel', () => {
    const room = 24 + 2 * LABEL_GAP;
    expect(placeLabel({ x: 150, y: room, width: 40, height: 40 }, size, screen).y).toBe(
      room - 24 - LABEL_GAP,
    );
    expect(placeLabel({ x: 150, y: room - 1, width: 40, height: 40 }, size, screen).y).toBe(
      room - 1 + 40 + LABEL_GAP,
    );
  });

  test('is held inside the screen on the right and on the left', () => {
    expect(placeLabel({ x: 390, y: 100, width: 40, height: 40 }, size, screen).x).toBe(
      400 - 100 - LABEL_GAP,
    );
    expect(placeLabel({ x: -30, y: 100, width: 40, height: 40 }, size, screen).x).toBe(LABEL_GAP);
  });

  test('is held inside the screen at the bottom, and never above its top', () => {
    expect(placeLabel({ x: 10, y: 10, width: 40, height: 280 }, size, screen).y).toBe(
      300 - 24 - LABEL_GAP,
    );
    expect(placeLabel({ x: 10, y: -50, width: 40, height: 40 }, size, screen).y).toBe(LABEL_GAP);
  });
});
