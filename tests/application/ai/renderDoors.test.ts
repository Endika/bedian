import { describe, expect, test } from 'vitest';
import { describeDoors, hasDoors, MAX_SCENE_DOORS } from '../../../src/application/ai/renderDoors';
import type { Edge, GridMap } from '../../../src/domain/board/GridMap';
import { openMap, withEdge, withWall } from '../../domain/board/moveFixtures';

const all = () => true;
const door = (state: 'open' | 'closed' | 'locked'): Edge => ({ kind: 'door', state });
/** A map with a door on the right side of each of the cells. */
const doored = (cells: readonly (readonly [number, number])[], map: GridMap = openMap(20, 4)) =>
  cells.reduce((now, [x, y]) => withEdge(now, { x, y }, { x: x + 1, y }, door('closed')), map);
const linesOf = (text: string) => text.split('\n').slice(1);

describe('describing the doors', () => {
  test('tells which are open and between which cells, and not that one is locked', () => {
    let map = withEdge(openMap(8, 4), { x: 2, y: 1 }, { x: 3, y: 1 }, door('open'));
    map = withEdge(map, { x: 5, y: 1 }, { x: 5, y: 2 }, door('locked'));
    expect(describeDoors(map, [{ x: 0, y: 0 }], all).split('\n')).toStrictEqual([
      'Doors in sight (the two cells each stands between):',
      '- open between 2,1 and 3,1',
      '- closed between 5,1 and 5,2',
    ]);
  });

  test('says nothing of walls nor of a secret door', () => {
    const secret: Edge = { kind: 'secretDoor', state: 'closed' };
    const map = withEdge(
      withWall(openMap(8, 4), { x: 1, y: 0 }, { x: 2, y: 0 }),
      { x: 4, y: 0 },
      { x: 5, y: 0 },
      secret,
    );
    expect(hasDoors(map)).toBe(false);
    expect(describeDoors(map, [{ x: 0, y: 0 }], all)).toBe('');
    expect(hasDoors(doored([[4, 0]]))).toBe(true);
  });

  test('tells of a door when either side of it is known', () => {
    const map = doored([[4, 1]]);
    for (const [x, told] of [
      [3, 0],
      [4, 1],
      [5, 1],
      [6, 0],
    ] as const) {
      const text = describeDoors(map, [{ x: 0, y: 0 }], (index) => index === 20 + x);
      expect(text === '' ? 0 : linesOf(text).length).toBe(told);
    }
  });

  test('takes no cell outside the map for a known one', () => {
    const { width, height } = openMap(6, 4);
    const border = [
      [
        { x: -1, y: 1 },
        { x: 0, y: 1 },
      ],
      [
        { x: 5, y: 1 },
        { x: 6, y: 1 },
      ],
      [
        { x: 2, y: -1 },
        { x: 2, y: 0 },
      ],
      [
        { x: 2, y: 3 },
        { x: 2, y: 4 },
      ],
    ] as const;
    for (const [a, b] of border) {
      const inside = a.x < 0 || a.y < 0 ? b : a;
      const map = withEdge(openMap(width, height), a, b, door('closed'));
      const asked: number[] = [];
      describeDoors(map, [{ x: 0, y: 0 }], (index) => {
        asked.push(index);
        return false;
      });
      expect(asked).toStrictEqual([inside.y * width + inside.x]);
    }
  });

  test('says the rooms at its two sides to a reader that is given them', () => {
    const map = withEdge(doored([[4, 1]]), { x: 19, y: 2 }, { x: 20, y: 2 }, door('open'));
    const rooms = [
      { name: 'Nave', cells: [23, 24] },
      { name: 'Cripta', cells: [25, 26] },
    ];
    const known = (index: number) => index === 24 || index === 59;
    const lines = describeDoors(map, [{ x: 0, y: 0 }], known, rooms).split('\n');
    expect(lines[0]).toMatch(/^Doors in sight .*never say its name.*before they go in\):$/);
    expect(lines.slice(1)).toStrictEqual([
      '- closed between 4,1 and 5,1, from "Nave" to "Cripta" (unseen)',
      '- open between 19,2 and 20,2, from no named room to off the map',
    ]);
  });

  test('puts the nearest to anyone of the party first, across or down, and keeps to the most', () => {
    const map = doored([
      [1, 0],
      [9, 3],
      [14, 0],
    ]);
    const party = [
      { x: 15, y: 0 },
      { x: 3, y: 3 },
    ];
    expect(linesOf(describeDoors(map, party, all))).toStrictEqual([
      '- closed between 14,0 and 15,0',
      '- closed between 1,0 and 2,0',
      '- closed between 9,3 and 10,3',
    ]);
    const rows = doored([
      [0, 0],
      [1, 3],
    ]);
    expect(linesOf(describeDoors(rows, [{ x: 0, y: 3 }], all))[0]).toBe(
      '- closed between 1,3 and 2,3',
    );
    const many = doored(Array.from({ length: MAX_SCENE_DOORS + 3 }, (_, x) => [x, 0] as const));
    const told = linesOf(describeDoors(many, [{ x: 15, y: 0 }], all));
    expect(told).toHaveLength(MAX_SCENE_DOORS);
    expect(told[0]).toBe('- closed between 14,0 and 15,0');
  });
});
