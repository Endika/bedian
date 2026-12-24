import { describe, expect, test } from 'vitest';
import type { GridMap, Zone } from '../../../src/domain/board/GridMap';
import { arrivalSide, passageTo, wayInFrom, withPassage } from '../../../src/domain/board/passages';
import { openMap, withTerrain, withWall } from './moveFixtures';

const area = (width: number, cells: [number, number][]): Zone => ({
  id: 'area',
  kind: 'area',
  name: 'Plaza',
  dc: null,
  skillId: null,
  cells: cells.map(([x, y]) => y * width + x),
});

describe('the ways between two maps', () => {
  test('are kept by board, and the first stays where it is', () => {
    const map = withPassage(openMap(5, 5), 'b2', { x: 1, y: 2 });
    expect(passageTo(openMap(5, 5), 'b2')).toBeNull();
    expect(passageTo(map, 'b2')).toStrictEqual({ x: 1, y: 2 });
    expect(passageTo(map, 'b3')).toBeNull();
    expect(withPassage(map, 'b2', { x: 4, y: 4 })).toBe(map);
    expect(withPassage(map, 'b3', { x: 4, y: 4 }).passages).toStrictEqual([
      { to: 'b2', x: 1, y: 2 },
      { to: 'b3', x: 4, y: 4 },
    ]);
  });
});

describe('the way in from a map that is joined by none', () => {
  const from = openMap(9, 9);
  // One area in a single cell is its own entrance: (3, 3).
  const village = (map: GridMap): GridMap => ({ ...map, zones: [area(map.width, [[3, 3]])] });
  const to = village(openMap(9, 7));

  test.each([
    ['right', { x: 8, y: 4 }, { x: 0, y: 3 }],
    ['left', { x: 0, y: 4 }, { x: 8, y: 3 }],
    ['top', { x: 4, y: 0 }, { x: 3, y: 6 }],
    ['bottom', { x: 4, y: 8 }, { x: 3, y: 0 }],
    ['nearest of two', { x: 7, y: 8 }, { x: 3, y: 0 }],
    ['one of two as near', { x: 0, y: 0 }, { x: 8, y: 3 }],
  ])('faces the side the party left by, the %s one', (_, left, way) => {
    expect(wayInFrom(to, from, left)).toStrictEqual(way);
  });

  test('is none when the party left from the middle, or there is no entrance to compare with', () => {
    expect(wayInFrom(to, from, { x: 4, y: 4 })).toBeNull();
    expect(wayInFrom(to, from, { x: 5, y: 5 })).toBeNull();
    expect(wayInFrom(openMap(9, 7), from, { x: 8, y: 4 })).toBeNull();
  });

  test('counts a cell half way from the middle to the border as by that side', () => {
    const wide = openMap(8, 8);
    expect(wayInFrom(to, wide, { x: 5, y: 4 })).toBeNull();
    expect(wayInFrom(to, wide, { x: 6, y: 4 })).toStrictEqual({ x: 0, y: 3 });
    expect(wayInFrom(to, openMap(6, 6), { x: 4, y: 3 })).toStrictEqual({ x: 0, y: 3 });
  });

  test('goes no farther than can be walked from the entrance', () => {
    const rows = Array.from({ length: 7 }, (_, y) => y);
    const walled = rows.reduce((map, y) => withWall(map, { x: 1, y }, { x: 2, y }), to);
    expect(wayInFrom(walled, from, { x: 8, y: 4 })).toStrictEqual({ x: 2, y: 3 });
  });

  test('is the first of two cells as far and as near to the entrance', () => {
    const split = withTerrain(to, { x: 0, y: 3 }, 'impassable');
    expect(wayInFrom(split, from, { x: 8, y: 4 })).toStrictEqual({ x: 0, y: 2 });
  });

  test('is the entrance itself when nobody could stand on it', () => {
    const blocked = withTerrain(to, { x: 3, y: 3 }, 'impassable');
    expect(wayInFrom(blocked, from, { x: 8, y: 4 })).toStrictEqual({ x: 3, y: 3 });
  });
});

test('who leaves by one side comes in by the opposite one, and from the middle by none', () => {
  const from = openMap(9, 9);
  expect(arrivalSide(from, { x: 8, y: 4 })).toBe('left');
  expect(arrivalSide(from, { x: 4, y: 0 })).toBe('bottom');
  expect(arrivalSide(from, { x: 4, y: 4 })).toBeNull();
});
