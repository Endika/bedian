import { describe, expect, test } from 'vitest';
import {
  PARTY_CLEARANCE,
  placeFoes,
  type WantedFoe,
} from '../../../../src/domain/board/encounter/placeFoes';
import type { GridMap, SizeCategory, Terrain, Zone } from '../../../../src/domain/board/GridMap';
import { galleryMap } from '../galleryMap';
import { openMap, withDiagonal, withEdge, withTerrain, withWall } from '../moveFixtures';
import { placed, withProps } from '../propFixtures';

const foe = (label: string, category: SizeCategory = 'medium'): WantedFoe => ({
  label,
  name: label,
  monsterId: 'gul',
  category,
});

const standing = (x: number, y: number, size = 1, side: 'party' | 'foe' = 'foe') => ({
  x,
  y,
  size,
  side,
});

const at = (plan: ReturnType<typeof placeFoes>) =>
  plan.placed.map(({ label, x, y }) => `${label}@${x},${y}`);

const room = (map: GridMap, name: string, cells: readonly [number, number][], kind = 'area') => {
  const zone: Zone = {
    id: `zone-${name}`,
    kind: kind as Zone['kind'],
    name,
    dc: null,
    skillId: null,
    cells: cells.map(([x, y]) => y * map.width + x),
  };
  return { ...map, zones: [...map.zones, zone] };
};

/** Every cell of the map impassable but the ones given. */
function onlyGround(map: GridMap, ground: readonly [number, number][]): GridMap {
  const open = new Set(ground.map(([x, y]) => y * map.width + x));
  return {
    ...map,
    terrain: map.terrain.map((_, cell): Terrain => (open.has(cell) ? 'normal' : 'impassable')),
  };
}

describe('placing the foes of an encounter', () => {
  test('gathers them round the middle of the map, one cell each, in a fixed order', () => {
    const plan = placeFoes(openMap(11, 9), [], [foe('A'), foe('B'), foe('C'), foe('D')], '');
    expect(at(plan)).toStrictEqual(['A@5,4', 'B@5,3', 'C@4,4', 'D@6,4']);
    expect(plan.left).toStrictEqual([]);
  });

  test('gives the biggest the middle, but answers in the order asked', () => {
    const plan = placeFoes(openMap(11, 9), [], [foe('small'), foe('big', 'large')], '');
    expect(at(plan)).toStrictEqual(['small@6,4', 'big@4,3']);
  });

  test('keeps the order asked between foes of one size', () => {
    const plan = placeFoes(openMap(11, 9), [], [foe('first', 'large'), foe('second', 'large')], '');
    expect(at(plan)[0]).toBe('first@4,3');
  });

  test('leaves the room of a place that names one, and puts the foes inside it', () => {
    const map = room(openMap(8, 6), 'Cripta', [
      [1, 1],
      [2, 1],
      [3, 1],
      [1, 2],
      [2, 2],
      [3, 2],
    ]);
    const plan = placeFoes(map, [], [foe('A'), foe('B'), foe('C')], '  CRÍPTA ');
    expect(at(plan)).toStrictEqual(['A@2,1', 'B@2,2', 'C@1,1']);
  });

  test('says what the room has no room for, in the order asked, and puts nothing outside it', () => {
    const map = room(openMap(8, 6), 'Cripta', [
      [1, 1],
      [2, 1],
    ]);
    const plan = placeFoes(map, [], [foe('A'), foe('B'), foe('C')], 'Cripta');
    expect(at(plan)).toStrictEqual(['A@1,1', 'B@2,1']);
    expect(plan.left.map(({ label }) => label)).toStrictEqual(['C']);
  });

  test('keeps a foe whole inside the room, as big as it is', () => {
    const map = room(openMap(8, 6), 'Cripta', [
      [1, 1],
      [2, 1],
      [3, 1],
      [1, 2],
      [2, 2],
    ]);
    const plan = placeFoes(map, [], [foe('big', 'large')], 'Cripta');
    expect(at(plan)).toStrictEqual(['big@1,1']);
    expect(placeFoes(map, [], [foe('huge', 'huge')], 'Cripta').left).toHaveLength(1);
  });

  test.each([
    ['names no room', 'Atrio'],
    ['has no name', ''],
    ['is a blank', '   '],
  ])('uses the middle of the map when the place %s', (_, name) => {
    const map = room(openMap(11, 9), 'Cripta', [[0, 0]]);
    expect(at(placeFoes(map, [], [foe('A')], name))).toStrictEqual(['A@5,4']);
  });

  test('finds the room however the punctuation of its name is written', () => {
    const map = room(openMap(8, 6), 'Sala, del trono', [
      [1, 1],
      [2, 1],
    ]);
    expect(at(placeFoes(map, [], [foe('A')], 'sala del  trono'))).toStrictEqual(['A@1,1']);
  });

  test('does not take a room for a place whose words are split elsewhere', () => {
    const map = room(openMap(11, 9), 'Torre alta', [[0, 0]]);
    expect(at(placeFoes(map, [], [foe('A')], 'Torreal ta'))).toStrictEqual(['A@5,4']);
  });

  test('does not take a room with no name for the place with none', () => {
    const map = room(openMap(11, 9), '', [[0, 0]]);
    expect(at(placeFoes(map, [], [foe('A')], ''))).toStrictEqual(['A@5,4']);
    expect(at(placeFoes(map, [], [foe('A')], '·'))).toStrictEqual(['A@5,4']);
  });

  test('uses the middle of the map when two rooms share the name', () => {
    let map = room(openMap(11, 9), 'Cripta', [[0, 0]]);
    map = room(map, 'cripta', [[10, 8]]);
    expect(at(placeFoes(map, [], [foe('A')], 'Cripta'))).toStrictEqual(['A@5,4']);
  });

  test('does not take a trap or a secret for a room', () => {
    for (const kind of ['trap', 'secret', 'trigger']) {
      const map = room(openMap(11, 9), 'Cripta', [[0, 0]], kind);
      expect(at(placeFoes(map, [], [foe('A')], 'Cripta'))).toStrictEqual(['A@5,4']);
    }
  });

  test('never stands on impassable or watery ground, but may on difficult ground', () => {
    const map = onlyGround(openMap(5, 5), [
      [0, 0],
      [1, 0],
      [2, 0],
    ]);
    const watery = withTerrain(map, { x: 1, y: 0 }, 'water');
    expect(at(placeFoes(watery, [], [foe('A'), foe('B'), foe('C')], ''))).toStrictEqual([
      'A@2,0',
      'B@0,0',
    ]);
    const rough = withTerrain(map, { x: 1, y: 0 }, 'difficult');
    expect(placeFoes(rough, [], [foe('A'), foe('B'), foe('C')], '').left).toStrictEqual([]);
  });

  test('never stands on a diagonal wall', () => {
    const map = withDiagonal(
      onlyGround(openMap(5, 5), [
        [0, 0],
        [1, 0],
      ]),
      { x: 0, y: 0 },
      'slash',
    );
    expect(at(placeFoes(map, [], [foe('A'), foe('B')], ''))).toStrictEqual(['A@1,0']);
  });

  test('never stands on a token of the board, hidden or not, and counts every cell of a big one', () => {
    const plan = placeFoes(
      openMap(11, 9),
      [standing(5, 4, 2), standing(5, 3, 1, 'foe')],
      [foe('A')],
      '',
    );
    expect(at(plan)).toStrictEqual(['A@4,4']);
  });

  test('never puts two foes on one cell, nor a big one over a small one', () => {
    const plan = placeFoes(openMap(11, 9), [], [foe('A'), foe('B', 'large'), foe('C')], '');
    const cells = plan.placed.flatMap(({ x, y, category }) =>
      category === 'large'
        ? [`${x},${y}`, `${x + 1},${y}`, `${x},${y + 1}`, `${x + 1},${y + 1}`]
        : [`${x},${y}`],
    );
    expect(new Set(cells).size).toBe(6);
  });

  test('keeps a big foe from a square with a wall inside it', () => {
    const ground: [number, number][] = [
      [1, 1],
      [2, 1],
      [1, 2],
      [2, 2],
    ];
    const map = onlyGround(openMap(5, 5), ground);
    expect(at(placeFoes(map, [], [foe('big', 'large')], ''))).toStrictEqual(['big@1,1']);
    for (const walled of [
      withWall(map, { x: 1, y: 1 }, { x: 2, y: 1 }),
      withWall(map, { x: 1, y: 1 }, { x: 1, y: 2 }),
      withWall(map, { x: 2, y: 2 }, { x: 2, y: 1 }),
      withWall(map, { x: 1, y: 2 }, { x: 2, y: 2 }),
      withEdge(map, { x: 1, y: 1 }, { x: 2, y: 1 }, { kind: 'window' }),
      withEdge(map, { x: 1, y: 1 }, { x: 1, y: 2 }, { kind: 'door', state: 'open' }),
    ]) {
      expect(placeFoes(walled, [], [foe('big', 'large')], '').left).toHaveLength(1);
    }
  });

  test('does not mind a wall on the outside of a big foe', () => {
    const ground = onlyGround(openMap(5, 5), [
      [1, 1],
      [2, 1],
      [1, 2],
      [2, 2],
    ]);
    const map = [
      [
        { x: 0, y: 1 },
        { x: 1, y: 1 },
      ],
      [
        { x: 2, y: 2 },
        { x: 3, y: 2 },
      ],
      [
        { x: 1, y: 2 },
        { x: 1, y: 3 },
      ],
      [
        { x: 2, y: 2 },
        { x: 2, y: 3 },
      ],
    ].reduce((walled, [a, b]) => withWall(walled, a as never, b as never), ground);
    expect(placeFoes(map, [], [foe('big', 'large')], '').placed).toHaveLength(1);
  });

  test('keeps a big foe whole on the map, at its edges too', () => {
    const map = onlyGround(openMap(5, 5), [
      [3, 3],
      [4, 3],
      [3, 4],
      [4, 4],
    ]);
    expect(at(placeFoes(map, [], [foe('big', 'large')], ''))).toStrictEqual(['big@3,3']);
    const narrow = onlyGround(openMap(5, 5), [
      [4, 0],
      [4, 1],
      [0, 1],
      [0, 2],
    ]);
    expect(placeFoes(narrow, [], [foe('big', 'large')], '').left).toHaveLength(1);
    const flat = onlyGround(openMap(5, 5), [
      [0, 4],
      [1, 4],
    ]);
    expect(placeFoes(flat, [], [foe('big', 'large')], '').left).toHaveLength(1);
  });

  test('keeps away from the party where the map is big enough', () => {
    const plan = placeFoes(openMap(11, 9), [standing(5, 4, 1, 'party')], [foe('A')], '');
    expect(at(plan)).toStrictEqual(['A@5,0']);
    expect(PARTY_CLEARANCE).toBe(3);
  });

  test('keeps away from each member of the party, not only from where they all are', () => {
    const party = [standing(5, 4, 1, 'party'), standing(0, 8, 1, 'party')];
    expect(at(placeFoes(openMap(11, 9), party, [foe('A')], ''))).toStrictEqual(['A@5,0']);
  });

  test('keeps away from every cell of a big party token', () => {
    const plan = placeFoes(openMap(11, 9), [standing(4, 3, 2, 'party')], [foe('A')], '');
    const [placed] = plan.placed;
    expect(
      Math.max(Math.abs((placed?.x ?? 0) - 4.5), Math.abs((placed?.y ?? 0) - 3.5)),
    ).toBeGreaterThan(3.5);
  });

  test('stands as far from the party as the map allows when it is all near', () => {
    const plan = placeFoes(openMap(5, 5), [standing(2, 2, 1, 'party')], [foe('A'), foe('B')], '');
    expect(at(plan)).toStrictEqual(['A@2,1', 'B@1,2']);
  });

  test('keeps exactly the clearance from the party along a row and along a column', () => {
    const row = onlyGround(
      openMap(11, 9),
      Array.from({ length: 11 }, (_, x): [number, number] => [x, 4]),
    );
    const foes = ['A', 'B', 'C', 'D', 'E'].map((label) => foe(label));
    expect(at(placeFoes(row, [standing(5, 4, 1, 'party')], foes, ''))).toStrictEqual([
      'A@1,4',
      'B@9,4',
      'C@0,4',
      'D@10,4',
      'E@4,4',
    ]);
    const column = onlyGround(
      openMap(11, 9),
      Array.from({ length: 9 }, (_, y): [number, number] => [5, y]),
    );
    expect(at(placeFoes(column, [standing(5, 4, 1, 'party')], foes.slice(0, 3), ''))).toStrictEqual(
      ['A@5,0', 'B@5,8', 'C@5,3'],
    );
  });

  test('counts a big foe as near the party when any cell of it is near', () => {
    const cells = [2, 3, 4, 9, 10].flatMap((x): [number, number][] => [
      [x, 0],
      [x, 1],
    ]);
    const map = room(openMap(12, 2), 'Sala', cells);
    const plan = placeFoes(map, [standing(0, 0, 1, 'party')], [foe('A', 'large')], 'Sala');
    expect(at(plan)).toStrictEqual(['A@9,0']);
  });

  test('does not take a foe for the party', () => {
    const plan = placeFoes(openMap(11, 9), [standing(5, 4, 1, 'foe')], [foe('A')], '');
    expect(at(plan)).toStrictEqual(['A@5,3']);
  });

  test('puts the party of the other side of the map out of the way of nobody', () => {
    const plan = placeFoes(openMap(11, 9), [standing(0, 0, 1, 'party')], [foe('A')], '');
    expect(at(plan)).toStrictEqual(['A@5,4']);
  });

  test('places nothing for no foes', () => {
    expect(placeFoes(openMap(5, 5), [], [], '')).toStrictEqual({ placed: [], left: [] });
  });

  test('gives back the ones with no room in the order asked', () => {
    const map = onlyGround(openMap(5, 5), [[0, 0]]);
    const plan = placeFoes(map, [], [foe('A'), foe('B', 'large'), foe('C')], '');
    expect(plan.placed.map(({ label }) => label)).toStrictEqual(['A']);
    expect(plan.left.map(({ label }) => label)).toStrictEqual(['B', 'C']);
  });

  test('never puts a foe on the rock of the gallery, in the room it is asked for or out of it', () => {
    const gallery = room(galleryMap(), 'Cámara', [
      [24, 5],
      [25, 5],
      [24, 6],
      [25, 6],
    ]);
    const plan = placeFoes(gallery, [], [foe('A'), foe('B')], 'Cámara');
    expect(at(plan)).toStrictEqual(['A@24,5', 'B@25,5']);
    const anywhere = placeFoes(galleryMap(), [], [foe('A'), foe('B')], '');
    expect(at(anywhere)).toStrictEqual(['A@18,4', 'B@19,4']);
  });

  test('keeps foes from a prop with no way through', () => {
    const map = withProps(openMap(3, 1), [placed('sarcophagus', 1, 0)]);
    expect(at(placeFoes(map, [], [foe('A'), foe('B'), foe('C')], ''))).toStrictEqual([
      'A@0,0',
      'B@2,0',
    ]);
  });
});
