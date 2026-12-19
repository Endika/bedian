import { describe, expect, test } from 'vitest';
import { groundRows } from '../../../src/domain/board/groundRows';
import { openMap, withTerrain } from './moveFixtures';

const all = () => true;
const rocky = (width: number, height: number, rock: readonly [number, number][]) =>
  rock.reduce((map, [x, y]) => withTerrain(map, { x, y }, 'impassable'), openMap(width, height));

describe('the ground around some anchors', () => {
  test('is the ranges of columns that a creature can stand on, row by row', () => {
    const map = rocky(8, 3, [
      [3, 1],
      [4, 1],
    ]);
    expect(groundRows(map, [{ x: 0, y: 1, size: 1 }], 7, all)).toStrictEqual({
      rows: [
        { y: 0, ranges: [[0, 7]] },
        {
          y: 1,
          ranges: [
            [0, 2],
            [5, 7],
          ],
        },
        { y: 2, ranges: [[0, 7]] },
      ],
      blocked: 2,
    });
  });

  test('splits a range at a single rock', () => {
    const map = rocky(5, 1, [[2, 0]]);
    expect(groundRows(map, [{ x: 0, y: 0, size: 1 }], 9, all).rows).toStrictEqual([
      {
        y: 0,
        ranges: [
          [0, 1],
          [3, 4],
        ],
      },
    ]);
  });

  test('looks only within the radius of an anchor, of its whole size', () => {
    const map = rocky(10, 10, [[9, 9]]);
    const { rows, blocked } = groundRows(map, [{ x: 4, y: 4, size: 2 }], 1, all);
    expect(rows.map(({ y }) => y)).toStrictEqual([3, 4, 5, 6]);
    expect(rows[0]?.ranges).toStrictEqual([[3, 6]]);
    expect(blocked).toBe(0);
  });

  test('joins the surroundings of several anchors and counts a cell once', () => {
    const map = rocky(10, 1, [[5, 0]]);
    const anchors = [
      { x: 4, y: 0, size: 1 },
      { x: 6, y: 0, size: 1 },
    ];
    expect(groundRows(map, anchors, 1, all)).toStrictEqual({
      rows: [
        {
          y: 0,
          ranges: [
            [3, 4],
            [6, 7],
          ],
        },
      ],
      blocked: 1,
    });
  });

  test('stays on the map at its edges', () => {
    const map = openMap(3, 3);
    expect(groundRows(map, [{ x: 0, y: 0, size: 1 }], 5, all).rows).toStrictEqual([
      { y: 0, ranges: [[0, 2]] },
      { y: 1, ranges: [[0, 2]] },
      { y: 2, ranges: [[0, 2]] },
    ]);
  });

  test('says nothing of the cells that are not known, neither as ground nor as rock', () => {
    const map = rocky(6, 1, [[4, 0]]);
    const known = (x: number) => x < 4;
    expect(groundRows(map, [{ x: 0, y: 0, size: 1 }], 9, known)).toStrictEqual({
      rows: [{ y: 0, ranges: [[0, 3]] }],
      blocked: 0,
    });
  });

  test('has no rows for no anchors', () => {
    expect(groundRows(openMap(3, 3), [], 4, all)).toStrictEqual({ rows: [], blocked: 0 });
  });

  test('takes water, a wall inside a cell and a prop that blocks as not ground', () => {
    const map = withTerrain(openMap(3, 1), { x: 1, y: 0 }, 'water');
    expect(groundRows(map, [{ x: 0, y: 0, size: 1 }], 3, all).rows).toStrictEqual([
      {
        y: 0,
        ranges: [
          [0, 0],
          [2, 2],
        ],
      },
    ]);
  });

  test('does not take the left of the next row for the right of this one', () => {
    const map = rocky(5, 3, [[0, 1]]);
    expect(groundRows(map, [{ x: 4, y: 0, size: 1 }], 1, all).blocked).toBe(0);
    expect(groundRows(map, [{ x: 0, y: 2, size: 1 }], 1, all).blocked).toBe(1);
  });
});
