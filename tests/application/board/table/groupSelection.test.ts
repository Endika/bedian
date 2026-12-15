import { describe, expect, test } from 'vitest';
import {
  addIds,
  cellRectBetween,
  toggleId,
  tokensInRect,
} from '../../../../src/application/board/table/groupSelection';

describe('the cells a drag covers', () => {
  test('are the cells of both ends and all between, whichever way it went', () => {
    const expected = { from: { x: 1, y: 2 }, to: { x: 3, y: 4 } };
    expect(cellRectBetween({ x: 45, y: 85 }, { x: 150, y: 170 }, 40)).toStrictEqual(expected);
    expect(cellRectBetween({ x: 150, y: 170 }, { x: 45, y: 85 }, 40)).toStrictEqual(expected);
    expect(cellRectBetween({ x: 45, y: 170 }, { x: 150, y: 85 }, 40)).toStrictEqual(expected);
  });

  test('is one cell when both ends are in it', () => {
    expect(cellRectBetween({ x: 41, y: 1 }, { x: 79, y: 39 }, 40)).toStrictEqual({
      from: { x: 1, y: 0 },
      to: { x: 1, y: 0 },
    });
  });
});

describe('the tokens in a block of cells', () => {
  const token = (id: string, x: number, y: number, size = 1) => ({ id, x, y, size });
  const rect = { from: { x: 2, y: 2 }, to: { x: 4, y: 3 } };

  test('are those with a cell inside it, the edges included', () => {
    const inside = [token('a', 2, 2), token('b', 4, 3), token('c', 3, 2)];
    const outside = [token('d', 1, 2), token('e', 5, 3), token('f', 3, 1), token('g', 3, 4)];
    expect(tokensInRect([...outside, ...inside], rect).map((found) => found.id)).toStrictEqual([
      'a',
      'b',
      'c',
    ]);
  });

  test('include a large one when only a corner of it is inside', () => {
    expect(tokensInRect([token('big', 0, 0, 3)], rect)).toHaveLength(1);
    expect(tokensInRect([token('big', 4, 3, 2)], rect)).toHaveLength(1);
    expect(tokensInRect([token('far', 5, 0, 2)], rect)).toHaveLength(0);
  });

  test('keep the order they came in and are none when there are none', () => {
    expect(
      tokensInRect([token('b', 3, 2), token('a', 2, 2)], rect).map((found) => found.id),
    ).toStrictEqual(['b', 'a']);
    expect(tokensInRect([], rect)).toStrictEqual([]);
  });
});

describe('choosing one more or one less', () => {
  test('toggling adds an id at the end, or takes it away', () => {
    expect(toggleId(['a', 'b'], 'c')).toStrictEqual(['a', 'b', 'c']);
    expect(toggleId(['a', 'b', 'c'], 'b')).toStrictEqual(['a', 'c']);
    expect(toggleId([], 'a')).toStrictEqual(['a']);
  });

  test('adding several keeps the order and each id once', () => {
    expect(addIds(['a', 'b'], ['c', 'a', 'd'])).toStrictEqual(['a', 'b', 'c', 'd']);
    expect(addIds([], ['x'])).toStrictEqual(['x']);
    expect(addIds(['a'], [])).toStrictEqual(['a']);
  });
});
