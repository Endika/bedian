import { describe, expect, test } from 'vitest';
import { planArrival } from '../../../src/domain/board/arrivalPlan';
import type { Formation } from '../../../src/domain/board/formation';
import type { GridMap, SizeCategory } from '../../../src/domain/board/GridMap';
import { galleryMap } from './galleryMap';
import { openMap, withTerrain, withWall } from './moveFixtures';

const member = (label: string, dx: number, dy: number, category: SizeCategory = 'medium') => ({
  label,
  side: 'party' as const,
  category,
  ambientScript: null,
  monsterId: null,
  speedFeet: 30,
  hidden: false,
  noticeDc: null,
  ownerId: 'u1',
  characterId: null,
  dx,
  dy,
});

const places = (plan: ReturnType<typeof planArrival>) =>
  plan.ok ? plan.spots.map(({ at }) => `${at.x},${at.y}`) : plan.reason;

const rock = (map: GridMap, cells: readonly [number, number][]): GridMap =>
  cells.reduce((all, [x, y]) => withTerrain(all, { x, y }, 'impassable'), map);

describe('planning the arrival of a party', () => {
  test('keeps the formation where all of it stands on open ground of one region', () => {
    const formation: Formation = [member('a', 0, 0), member('b', 2, 0), member('c', 0, 1)];
    const plan = planArrival(formation, { x: 1, y: 1 }, openMap(6, 6), []);
    expect(plan).toStrictEqual({
      ok: true,
      moved: 0,
      spots: [
        { token: formation[0], at: { x: 1, y: 1 }, moved: false },
        { token: formation[1], at: { x: 3, y: 1 }, moved: false },
        { token: formation[2], at: { x: 1, y: 2 }, moved: false },
      ],
    });
  });

  test('takes a token off rock to the nearest open ground and keeps the others', () => {
    const map = rock(openMap(6, 6), [[3, 1]]);
    const formation: Formation = [member('a', 0, 0), member('b', 2, 0)];
    const plan = planArrival(formation, { x: 1, y: 1 }, map, []);
    expect(plan).toStrictEqual({
      ok: true,
      moved: 1,
      spots: [
        { token: formation[0], at: { x: 1, y: 1 }, moved: false },
        { token: formation[1], at: { x: 3, y: 0 }, moved: true },
      ],
    });
  });

  test('leaves nobody in the rock of the gallery, whatever the old formation looked like', () => {
    const formation: Formation = [member('a', 0, 0), member('b', 0, 5), member('c', 0, 6)];
    const plan = planArrival(formation, { x: 18, y: 1 }, galleryMap(), []);
    expect(places(plan)).toStrictEqual(['18,3', '18,4', '17,4']);
    expect(plan).toMatchObject({ ok: true, moved: 3 });
  });

  test('puts a party whose formation is wholly in rock on the open ground nearest to it', () => {
    const formation: Formation = [member('a', 0, 0), member('b', 1, 0)];
    expect(places(planArrival(formation, { x: 10, y: 7 }, galleryMap(), []))).toStrictEqual([
      '10,4',
      '11,4',
    ]);
  });

  test('keeps every token off the ones already on the board', () => {
    const formation: Formation = [member('a', 0, 0), member('b', 1, 0)];
    const plan = planArrival(formation, { x: 1, y: 1 }, openMap(6, 6), [{ x: 1, y: 1, size: 1 }]);
    expect(places(plan)).toStrictEqual(['1,0', '2,1']);
  });

  test('gives a large token a square that is all open ground', () => {
    const map = rock(openMap(6, 6), [[2, 2]]);
    const formation: Formation = [member('big', 0, 0, 'large')];
    expect(places(planArrival(formation, { x: 1, y: 1 }, map, []))).toStrictEqual(['1,0']);
  });

  test('puts them all in one region: the one nearest the middle that has room for all', () => {
    // A closet of one cell by the middle, a wall away from the hall on the left.
    let map = rock(openMap(9, 3), [
      [4, 0],
      [4, 2],
    ]);
    map = withWall(map, { x: 3, y: 1 }, { x: 4, y: 1 });
    map = withWall(map, { x: 4, y: 1 }, { x: 5, y: 1 });
    const formation: Formation = [member('a', 0, 0), member('b', 1, 0), member('c', 2, 0)];
    const plan = planArrival(formation, { x: 3, y: 1 }, map, []);
    expect(places(plan)).toStrictEqual(['3,1', '3,0', '3,2']);
  });

  test('puts them in the nearest region when it has room, even if the formation lay in two', () => {
    const map = withWall(openMap(6, 3), { x: 2, y: 0 }, { x: 3, y: 0 });
    const wall = [1, 2].reduce((all, y) => withWall(all, { x: 2, y: y }, { x: 3, y: y }), map);
    const formation: Formation = [member('a', 0, 0), member('b', 3, 0)];
    const plan = planArrival(formation, { x: 0, y: 0 }, wall, []);
    expect(places(plan)).toStrictEqual(['0,0', '2,0']);
    expect(plan).toMatchObject({ moved: 1 });
  });

  test('treats a shut door as a wall and an open door as a way', () => {
    const shut = [0, 1, 2].reduce((all, y) => withEdgeDoor(all, y, 'closed'), openMap(4, 3));
    const formation: Formation = [member('a', 0, 0), member('b', 3, 0)];
    expect(places(planArrival(formation, { x: 0, y: 0 }, shut, []))).toStrictEqual(['0,0', '1,0']);
    const open = [0, 1, 2].reduce((all, y) => withEdgeDoor(all, y, 'open'), openMap(4, 3));
    expect(places(planArrival(formation, { x: 0, y: 0 }, open, []))).toStrictEqual(['0,0', '3,0']);
  });

  test('has no plan when no region has room for all of them', () => {
    const map = rock(openMap(3, 1), [[1, 0]]);
    const formation: Formation = [member('a', 0, 0), member('b', 1, 0), member('c', 2, 0)];
    expect(planArrival(formation, { x: 0, y: 0 }, map, [])).toStrictEqual({
      ok: false,
      reason: 'no_room',
    });
  });

  test('has no plan on a map with no ground at all', () => {
    const map = rock(openMap(1, 1), [[0, 0]]);
    expect(planArrival([member('a', 0, 0)], { x: 0, y: 0 }, map, [])).toStrictEqual({
      ok: false,
      reason: 'no_room',
    });
  });

  describe('the regions of the map', () => {
    /** A map of the size where only the given cells are ground. */
    const ground = (width: number, height: number, cells: readonly [number, number][]) => {
      const open = new Set(cells.map(([x, y]) => y * width + x));
      const base = openMap(width, height);
      return {
        ...base,
        terrain: base.terrain.map((_, index) => (open.has(index) ? 'normal' : 'impassable')),
      } as GridMap;
    };
    const lost = [member('a', 6, 6)];

    test('end at the edge of the map: the last cell of a row is not next to the first of the next', () => {
      const map = ground(3, 2, [
        [2, 0],
        [0, 1],
      ]);
      const pair: Formation = [member('a', 0, 0), member('b', 1, 0)];
      expect(planArrival(pair, { x: 0, y: 0 }, map, [])).toStrictEqual({
        ok: false,
        reason: 'no_room',
      });
    });

    test('begin at the edge of the map: the first cell of a row is not next to the last of the one before', () => {
      const map = ground(3, 2, [
        [0, 0],
        [0, 1],
        [2, 0],
      ]);
      const three: Formation = [member('a', 0, 0), member('b', 0, 1), member('c', 2, 0)];
      expect(planArrival(three, { x: 0, y: 0 }, map, [])).toStrictEqual({
        ok: false,
        reason: 'no_room',
      });
    });

    test('are walked to the left, so that a cell under the start is joined to the one beside it', () => {
      const map = ground(2, 2, [
        [1, 0],
        [0, 1],
        [1, 1],
      ]);
      const three: Formation = [member('a', 0, 0), member('b', 1, 0), member('c', 0, 1)];
      expect(places(planArrival(three, { x: 0, y: 0 }, map, []))).toStrictEqual([
        '1,1',
        '1,0',
        '0,1',
      ]);
    });

    test('are walked upwards, so that a cell above the row of the start is joined too', () => {
      const map = ground(3, 2, [
        [0, 0],
        [2, 0],
        [0, 1],
        [1, 1],
        [2, 1],
      ]);
      const four: Formation = [
        member('a', 0, 0),
        member('b', 2, 0),
        member('c', 0, 1),
        member('d', 1, 1),
      ];
      const plan = planArrival(four, { x: 0, y: 0 }, map, []);
      expect(places(plan)).toStrictEqual(['0,0', '2,0', '0,1', '1,1']);
      expect(plan).toMatchObject({ moved: 0 });
    });

    test('are tried from the one nearest the middle of the map across, not the first found', () => {
      const map = ground(9, 3, [
        [0, 0],
        [0, 1],
        [0, 2],
        [1, 0],
        [1, 1],
        [1, 2],
        [4, 0],
        [4, 1],
        [4, 2],
      ]);
      const column: Formation = [member('a', 0, 0), member('b', 0, 1)];
      expect(places(planArrival(column, { x: 6, y: 0 }, map, []))).toStrictEqual(['4,0', '4,1']);
    });

    test('are tried from the one nearest the middle down the map, not the biggest or the lowest', () => {
      const map = ground(3, 9, [
        [1, 0],
        [1, 4],
        [1, 8],
      ]);
      expect(places(planArrival(lost, { x: 0, y: 0 }, map, []))).toStrictEqual(['1,4']);
    });

    test('are tied by the cells at the same distance from the middle, and the first of them wins', () => {
      let map = ground(3, 4, [
        [1, 1],
        [1, 2],
      ]);
      map = withWall(map, { x: 1, y: 1 }, { x: 1, y: 2 });
      expect(places(planArrival(lost, { x: 0, y: 0 }, map, []))).toStrictEqual(['1,1']);
    });

    test('are put in order by both distances together, as the square of one adds to the other', () => {
      const map = ground(9, 9, [
        [4, 0],
        [2, 4],
      ]);
      expect(places(planArrival(lost, { x: 0, y: 0 }, map, []))).toStrictEqual(['2,4']);
    });

    test('are put in order by their nearest cell, not their farthest', () => {
      const row = Array.from({ length: 9 }, (_, x): [number, number] => [x, 0]);
      const map = ground(9, 9, [...row, [0, 3]]);
      expect(places(planArrival(lost, { x: 0, y: 8 }, map, []))).toStrictEqual(['6,0']);
    });

    test('are put in order by distance whatever the order they were found in', () => {
      const map = ground(9, 3, [
        [0, 1],
        [4, 1],
      ]);
      expect(places(planArrival(lost, { x: 0, y: 0 }, map, []))).toStrictEqual(['4,1']);
    });
  });
});

function withEdgeDoor(map: GridMap, y: number, state: 'open' | 'closed') {
  const vertical = [...map.edges.vertical];
  vertical[y * (map.width + 1) + 2] = { kind: 'door', state };
  return { ...map, edges: { ...map.edges, vertical } };
}
