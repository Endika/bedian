import { describe, expect, test } from 'vitest';
import {
  makeDoorsFindable,
  unfindableDoors,
} from '../../../../src/application/board/editor/secretDoors';
import { assertGridMap } from '../../../../src/domain/board/assertGridMap';
import { type GridMap, SECRET_DOOR_DC, type Zone } from '../../../../src/domain/board/GridMap';
import { drawMap } from '../../../domain/board/visibility/visibilityFixtures';

const zone = (overrides: Partial<Zone>): Zone => ({
  id: 'z',
  kind: 'secret',
  name: 'Z',
  dc: 12,
  skillId: null,
  cells: [0],
  ...overrides,
});

const ids = () => {
  let count = 0;
  return () => `door-${++count}`;
};

/** A map of 5 by 5 cells where each `[row, column]` of the doubled drawing holds a border character. */
function draw(borders: readonly [number, number, string][], zones: Zone[] = []): GridMap {
  const rows = Array.from({ length: 11 }, (_, row) =>
    Array.from({ length: 11 }, (_, column) => (row % 2 === 1 && column % 2 === 1 ? '.' : ' ')),
  );
  for (const [row, column, char] of borders) (rows[row] as string[])[column] = char;
  return drawMap(
    rows.map((row) => row.join('')),
    { zones },
  );
}

/** A secret door between the cells (0, 0) and (1, 0), and another between (1, 0) and (2, 0). */
const corridor = (zones: Zone[] = []) =>
  draw(
    [
      [1, 2, 's'],
      [1, 4, 's'],
    ],
    zones,
  );

describe('the secret doors that nobody could find', () => {
  test('are none on a map without secret doors or with only plain ones, which is left as it is', () => {
    const plain = draw([[1, 2, 'd']]);
    expect(unfindableDoors(plain)).toBe(0);
    expect(makeDoorsFindable(plain, ids())).toBe(plain);
  });

  test('are the doors that no secret zone with a difficulty touches', () => {
    expect(unfindableDoors(corridor())).toBe(2);
    expect(unfindableDoors(corridor([zone({ cells: [0] })]))).toBe(1);
    expect(unfindableDoors(corridor([zone({ cells: [1] })]))).toBe(0);
    expect(unfindableDoors(corridor([zone({ cells: [2] })]))).toBe(1);
    expect(unfindableDoors(corridor([zone({ cells: [7] })]))).toBe(2);
  });

  test('are not touched by a zone without a difficulty or one that is not a secret', () => {
    expect(unfindableDoors(corridor([zone({ cells: [1], dc: null })]))).toBe(2);
    expect(unfindableDoors(corridor([zone({ cells: [1], kind: 'trap' })]))).toBe(2);
    expect(unfindableDoors(corridor([zone({ cells: [1], kind: 'area' })]))).toBe(2);
  });

  test('count an open secret door too', () => {
    expect(unfindableDoors(draw([[1, 2, 'u']]))).toBe(1);
  });
});

describe('making the secret doors findable', () => {
  test('puts a secret zone of difficulty 15 on the two cells beside a door', () => {
    const made = makeDoorsFindable(draw([[1, 2, 's']]), ids());
    expect(made.zones).toStrictEqual([
      {
        id: 'door-1',
        kind: 'secret',
        name: 'Puerta secreta 1',
        dc: 15,
        skillId: null,
        cells: [0, 1],
      },
    ]);
    expect(SECRET_DOOR_DC).toBe(15);
    expect(() => assertGridMap(made)).not.toThrow();
    expect(unfindableDoors(made)).toBe(0);
  });

  test('makes one zone for doors that share a cell, since one reaches both', () => {
    const made = makeDoorsFindable(corridor(), ids());
    expect(made.zones.map(({ id, cells }) => [id, cells])).toStrictEqual([['door-1', [0, 1]]]);
    expect(unfindableDoors(made)).toBe(0);
  });

  test('makes one for each door that no zone reaches, numbering after the names that are taken', () => {
    const map = draw(
      [
        [1, 2, 's'],
        [5, 6, 's'],
      ],
      [zone({ id: 'old', name: 'Puerta secreta 1', cells: [24], dc: null })],
    );
    const made = makeDoorsFindable(map, ids());
    expect(made.zones.map(({ name, cells }) => [name, cells])).toStrictEqual([
      ['Puerta secreta 1', [24]],
      ['Puerta secreta 2', [0, 1]],
      ['Puerta secreta 3', [12, 13]],
    ]);
  });

  test('leaves the map as it is when a zone reaches every door already', () => {
    const map = corridor([zone({ id: 'there', cells: [1] })]);
    expect(makeDoorsFindable(map, ids())).toBe(map);
  });

  test('puts two cells on a door between rows and one on a door on the edge of the map', () => {
    const cellsOf = (row: number, column: number) =>
      makeDoorsFindable(draw([[row, column, 's']]), ids()).zones[0]?.cells;
    expect(cellsOf(2, 1)).toStrictEqual([0, 5]);
    expect(cellsOf(1, 0)).toStrictEqual([0]);
    expect(cellsOf(0, 1)).toStrictEqual([0]);
    expect(cellsOf(1, 10)).toStrictEqual([4]);
    expect(cellsOf(10, 9)).toStrictEqual([24]);
  });
});
