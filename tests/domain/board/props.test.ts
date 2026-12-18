import { describe, expect, test } from 'vitest';
import { MAX_PROPS } from '../../../src/domain/board/GridMap';
import {
  coveredCells,
  isPropKnown,
  propBox,
  propBoxesWhere,
  propCells,
  propCellsWhere,
  propPlacementProblem,
  propProblem,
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

describe('propProblem', () => {
  const size = { width: 6, height: 5 };
  const none = new Set<number>();
  const at = (x: number, y: number, rotation: 0 | 90 | 180 | 270 = 0) => ({
    propId: 'sarcophagus',
    x,
    y,
    rotation,
  });

  test('is null for a prop that fits, up to each of the four borders', () => {
    expect(propProblem(at(0, 0), size, none)).toBeNull();
    expect(propProblem(at(5, 3), size, none)).toBeNull();
    expect(propProblem(at(3, 0, 90), size, none)).toBeNull();
    expect(propProblem(at(4, 4, 90), size, none)).toBeNull();
  });

  test('says out_of_bounds one cell past each border', () => {
    expect(propProblem(at(-1, 0), size, none)).toBe('out_of_bounds');
    expect(propProblem(at(0, -1), size, none)).toBe('out_of_bounds');
    expect(propProblem(at(6, 0), size, none)).toBe('out_of_bounds');
    expect(propProblem(at(0, 4), size, none)).toBe('out_of_bounds');
    expect(propProblem(at(5, 4, 90), size, none)).toBe('out_of_bounds');
  });

  test('says out_of_bounds for a cell that is not whole', () => {
    expect(propProblem(at(0.5, 0), size, none)).toBe('out_of_bounds');
    expect(propProblem(at(0, 0.5), size, none)).toBe('out_of_bounds');
  });

  test('says unknown before anything else for an id that is not in the catalogue', () => {
    expect(propProblem({ propId: 'nope', x: -9, y: 0, rotation: 0 }, size, none)).toBe('unknown');
  });

  test('says overlap when any cell it covers is taken, and not for a cell beside', () => {
    expect(propProblem(at(2, 2), size, new Set([2 * 6 + 2]))).toBe('overlap');
    expect(propProblem(at(2, 2), size, new Set([3 * 6 + 2]))).toBe('overlap');
    expect(propProblem(at(2, 2), size, new Set([2 * 6 + 3, 4 * 6 + 2, 2 * 6 + 1]))).toBeNull();
  });
});

describe('coveredCells', () => {
  test('lists the cells of every prop, as indices of the map', () => {
    const props = [placed('sarcophagus', 1, 0), placed('chest', 3, 2)];
    expect([...coveredCells(props, 6)].sort((a, b) => a - b)).toStrictEqual([1, 7, 15]);
  });

  test('leaves out the prop of the id given', () => {
    const props = [placed('sarcophagus', 1, 0, 0, 'a'), placed('chest', 3, 2, 0, 'b')];
    expect([...coveredCells(props, 6, 'a')]).toStrictEqual([15]);
  });
});

describe('propPlacementProblem', () => {
  const map = openMap(6, 5);
  const free = { propId: 'chest', x: 0, y: 0, rotation: 0 } as const;

  test('is null on a map without props', () => {
    expect(propPlacementProblem(map, free)).toBeNull();
  });

  test('sees the props of the map as taken, but not the one that is leaving', () => {
    const crowded = withProps(map, [placed('chest', 0, 0, 0, 'c')]);
    expect(propPlacementProblem(crowded, free)).toBe('overlap');
    expect(propPlacementProblem(crowded, free, 'c')).toBeNull();
  });

  test('says too_many when the map has the most props there can be, unless one is leaving', () => {
    const full = withProps(
      { ...map, width: 20, height: 20 },
      Array.from({ length: MAX_PROPS }, (_, n) =>
        placed('chest', n % 20, Math.floor(n / 20), 0, `f${n}`),
      ),
    );
    const elsewhere = { ...free, x: 0, y: 19 };
    expect(propPlacementProblem(full, elsewhere)).toBe('too_many');
    expect(propPlacementProblem(full, elsewhere, 'f0')).toBeNull();
  });

  test('allows one prop fewer than the most', () => {
    const almost = withProps(
      { ...map, width: 20, height: 20 },
      Array.from({ length: MAX_PROPS - 1 }, (_, n) =>
        placed('chest', n % 20, Math.floor(n / 20), 0, `f${n}`),
      ),
    );
    expect(propPlacementProblem(almost, { ...free, x: 0, y: 19 })).toBeNull();
  });
});

describe('a prop the party knows', () => {
  const sarcophagus = placed('sarcophagus', 3, 1, 0, 's');

  test('is any one of which the party knows a cell, by the index of the cell in the map', () => {
    expect(isPropKnown(sarcophagus, 10, (index) => index === 1 * 10 + 3)).toBe(true);
    expect(isPropKnown(sarcophagus, 10, (index) => index === 2 * 10 + 3)).toBe(true);
  });

  test('is not one of which the party knows only cells beside it', () => {
    expect(
      isPropKnown(sarcophagus, 10, (index) => [13 - 1, 13 + 1, 33 + 1, 3, 43].includes(index)),
    ).toBe(false);
  });

  test('is not one that is not in the catalogue', () => {
    expect(isPropKnown({ ...sarcophagus, propId: 'spaceship' }, 10, () => true)).toBe(false);
  });
});
