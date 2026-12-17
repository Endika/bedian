import { describe, expect, test } from 'vitest';
import {
  propBox,
  propBoxesWhere,
  propCells,
  propCellsWhere,
  propsOf,
  turnedSize,
} from '../../../src/domain/board/props';
import { openMap } from './moveFixtures';
import { placed, withProps } from './propFixtures';

describe('turnedSize', () => {
  const sarcophagus = { width: 1, height: 2 };

  test.each([
    [0, { width: 1, height: 2 }],
    [90, { width: 2, height: 1 }],
    [180, { width: 1, height: 2 }],
    [270, { width: 2, height: 1 }],
  ] as const)('at %i degrees', (rotation, expected) => {
    expect(turnedSize(sarcophagus, rotation)).toStrictEqual(expected);
  });
});

describe('propBox and propCells', () => {
  test('give the rectangle and the cells of a prop, row by row', () => {
    expect(propBox(placed('sarcophagus', 3, 4))).toStrictEqual({ x: 3, y: 4, width: 1, height: 2 });
    expect(propCells(placed('sarcophagus', 3, 4))).toStrictEqual([
      { x: 3, y: 4 },
      { x: 3, y: 5 },
    ]);
  });

  test('swap the sides when the prop is turned a quarter', () => {
    expect(propBox(placed('sarcophagus', 3, 4, 90))).toStrictEqual({
      x: 3,
      y: 4,
      width: 2,
      height: 1,
    });
    expect(propCells(placed('sarcophagus', 3, 4, 270))).toStrictEqual([
      { x: 3, y: 4 },
      { x: 4, y: 4 },
    ]);
    expect(propCells(placed('rug', 0, 0))).toHaveLength(6);
  });

  test('know nothing of a prop that is not in the catalogue', () => {
    expect(propBox(placed('dragon', 1, 1))).toBeNull();
    expect(propCells(placed('dragon', 1, 1))).toStrictEqual([]);
  });
});

describe('what the props of a map block', () => {
  const map = withProps(openMap(6, 6), [
    placed('sarcophagus', 1, 1),
    placed('column', 4, 4),
    placed('chair', 2, 2),
    placed('table', 0, 4, 90),
  ]);

  test('lists the rectangles of those that block movement, and of those that block sight', () => {
    expect(propBoxesWhere(map, 'blocksMove')).toStrictEqual([
      { x: 1, y: 1, width: 1, height: 2 },
      { x: 4, y: 4, width: 1, height: 1 },
      { x: 0, y: 4, width: 1, height: 2 },
    ]);
    expect(propBoxesWhere(map, 'blocksSight')).toStrictEqual([{ x: 4, y: 4, width: 1, height: 1 }]);
  });

  test('lists their cells as indices of the map', () => {
    expect([...propCellsWhere(map, 'blocksMove')].sort((a, b) => a - b)).toStrictEqual([
      7, 13, 24, 28, 30,
    ]);
    expect([...propCellsWhere(map, 'blocksSight')]).toStrictEqual([28]);
  });

  test('lists nothing for a map without props, or with one that is not in the catalogue', () => {
    expect(propsOf(openMap(6, 6))).toStrictEqual([]);
    expect(propBoxesWhere(openMap(6, 6), 'blocksMove')).toStrictEqual([]);
    expect(
      propCellsWhere(withProps(openMap(6, 6), [placed('dragon', 1, 1)]), 'blocksMove').size,
    ).toBe(0);
  });
});
