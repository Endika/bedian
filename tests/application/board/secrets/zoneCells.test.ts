import { describe, expect, test } from 'vitest';
import { anchorOf, zoneCells } from '../../../../src/application/board/secrets/zoneCells';

describe('the cells of a zone', () => {
  test('are read from their indices by the width of the map', () => {
    expect(zoneCells([0, 7, 10], 5)).toStrictEqual([
      { x: 0, y: 0 },
      { x: 2, y: 1 },
      { x: 0, y: 2 },
    ]);
    expect(zoneCells([], 5)).toStrictEqual([]);
  });

  test('are marked by the middle one in reading order, whatever order they come in', () => {
    expect(anchorOf([13], 5)).toStrictEqual({ x: 3, y: 2 });
    expect(anchorOf([12, 11, 10], 5)).toStrictEqual({ x: 1, y: 2 });
    expect(anchorOf([11, 6, 5, 10], 5)).toStrictEqual({ x: 0, y: 2 });
    expect(anchorOf([30, 2], 5)).toStrictEqual({ x: 0, y: 6 });
  });

  test('are not reordered in the answer they came in', () => {
    const cells = [12, 11, 10];
    anchorOf(cells, 5);
    expect(cells).toStrictEqual([12, 11, 10]);
  });
});
