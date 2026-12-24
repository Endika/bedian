import { describe, expect, test } from 'vitest';
import { MAX_PASTED_TOKENS } from '../../../../src/domain/board/BoardToken';
import {
  placeCast,
  roomNear,
  type WantedPiece,
} from '../../../../src/domain/board/encounter/placePieces';
import type { GridMap, SizeCategory, Terrain, Zone } from '../../../../src/domain/board/GridMap';
import { galleryMap } from '../galleryMap';
import { openMap, withDiagonal, withEdge, withTerrain, withWall } from '../moveFixtures';

const foe = (label: string, category: SizeCategory = 'medium'): WantedPiece => ({
  label,
  name: label,
  monsterId: 'gul',
  category,
});

/** The foes alone, in a place of that name. */
const placePieces = (
  map: GridMap,
  tokens: Parameters<typeof placeCast>[1],
  foes: readonly WantedPiece[],
  name: string,
) => placeCast(map, tokens, { name, foes, people: [], foesLurk: true });

const standing = (x: number, y: number, size = 1, side: 'party' | 'foe' = 'foe') => ({
  x,
  y,
  size,
  side,
});

const at = (plan: ReturnType<typeof placePieces>) =>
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
    const plan = placePieces(openMap(11, 9), [], [foe('A'), foe('B'), foe('C'), foe('D')], '');
    expect(at(plan)).toStrictEqual(['A@5,4', 'B@5,3', 'C@4,4', 'D@6,4']);
    expect(plan.left).toStrictEqual([]);
  });

  test('gives the biggest the middle, but answers in the order asked', () => {
    const plan = placePieces(openMap(11, 9), [], [foe('small'), foe('big', 'large')], '');
    expect(at(plan)).toStrictEqual(['small@6,4', 'big@4,3']);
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
    const plan = placePieces(map, [], [foe('A'), foe('B'), foe('C')], '  CRÍPTA ');
    expect(at(plan)).toStrictEqual(['A@2,1', 'B@2,2', 'C@1,1']);
  });

  test('finds the room however the punctuation of its name is written', () => {
    const map = room(openMap(8, 6), 'Sala, del trono', [
      [1, 1],
      [2, 1],
    ]);
    expect(at(placePieces(map, [], [foe('A')], 'sala del  trono'))).toStrictEqual(['A@1,1']);
  });

  test('does not take a room for a place whose words are split elsewhere', () => {
    const map = room(openMap(11, 9), 'Torre alta', [[0, 0]]);
    expect(at(placePieces(map, [], [foe('A')], 'Torreal ta'))).toStrictEqual(['A@5,4']);
  });

  test('does not take a room with no name for the place with none', () => {
    const map = room(openMap(11, 9), '', [[0, 0]]);
    expect(at(placePieces(map, [], [foe('A')], ''))).toStrictEqual(['A@5,4']);
    expect(at(placePieces(map, [], [foe('A')], '·'))).toStrictEqual(['A@5,4']);
  });

  test('does not take a trap or a secret for a room', () => {
    for (const kind of ['trap', 'secret', 'trigger']) {
      const map = room(openMap(11, 9), 'Cripta', [[0, 0]], kind);
      expect(at(placePieces(map, [], [foe('A')], 'Cripta'))).toStrictEqual(['A@5,4']);
    }
  });

  test('never stands on impassable or watery ground, but may on difficult ground', () => {
    const map = onlyGround(openMap(5, 5), [
      [0, 0],
      [1, 0],
      [2, 0],
    ]);
    const watery = withTerrain(map, { x: 1, y: 0 }, 'water');
    expect(at(placePieces(watery, [], [foe('A'), foe('B'), foe('C')], ''))).toStrictEqual([
      'A@2,0',
      'B@0,0',
    ]);
    const rough = withTerrain(map, { x: 1, y: 0 }, 'difficult');
    expect(placePieces(rough, [], [foe('A'), foe('B'), foe('C')], '').left).toStrictEqual([]);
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
    expect(at(placePieces(map, [], [foe('A'), foe('B')], ''))).toStrictEqual(['A@1,0']);
  });

  test('never stands on a token of the board, hidden or not, and counts every cell of a big one', () => {
    const plan = placePieces(
      openMap(11, 9),
      [standing(5, 4, 2), standing(5, 3, 1, 'foe')],
      [foe('A')],
      '',
    );
    expect(at(plan)).toStrictEqual(['A@4,4']);
  });

  test('never puts two foes on one cell, nor a big one over a small one', () => {
    const plan = placePieces(openMap(11, 9), [], [foe('A'), foe('B', 'large'), foe('C')], '');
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
    expect(at(placePieces(map, [], [foe('big', 'large')], ''))).toStrictEqual(['big@1,1']);
    for (const walled of [
      withWall(map, { x: 1, y: 1 }, { x: 2, y: 1 }),
      withWall(map, { x: 1, y: 1 }, { x: 1, y: 2 }),
      withWall(map, { x: 2, y: 2 }, { x: 2, y: 1 }),
      withWall(map, { x: 1, y: 2 }, { x: 2, y: 2 }),
      withEdge(map, { x: 1, y: 1 }, { x: 2, y: 1 }, { kind: 'window' }),
      withEdge(map, { x: 1, y: 1 }, { x: 1, y: 2 }, { kind: 'door', state: 'open' }),
    ]) {
      expect(placePieces(walled, [], [foe('big', 'large')], '').left).toHaveLength(1);
    }
  });

  test('keeps away from each member of the party, not only from where they all are', () => {
    const party = [standing(5, 4, 1, 'party'), standing(0, 8, 1, 'party')];
    expect(at(placePieces(openMap(11, 9), party, [foe('A')], ''))).toStrictEqual(['A@5,0']);
  });

  test('keeps exactly the clearance from the party along a row and along a column', () => {
    const row = onlyGround(
      openMap(11, 9),
      Array.from({ length: 11 }, (_, x): [number, number] => [x, 4]),
    );
    const foes = ['A', 'B', 'C', 'D', 'E'].map((label) => foe(label));
    expect(at(placePieces(row, [standing(5, 4, 1, 'party')], foes, ''))).toStrictEqual([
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
    expect(
      at(placePieces(column, [standing(5, 4, 1, 'party')], foes.slice(0, 3), '')),
    ).toStrictEqual(['A@5,0', 'B@5,8', 'C@5,3']);
  });

  test('counts a big foe as near the party when any cell of it is near', () => {
    const cells = [2, 3, 4, 9, 10].flatMap((x): [number, number][] => [
      [x, 0],
      [x, 1],
    ]);
    const map = room(openMap(12, 2), 'Sala', cells);
    const plan = placePieces(map, [standing(0, 0, 1, 'party')], [foe('A', 'large')], 'Sala');
    expect(at(plan)).toStrictEqual(['A@9,0']);
  });

  test('does not take a foe for the party', () => {
    const plan = placePieces(openMap(11, 9), [standing(5, 4, 1, 'foe')], [foe('A')], '');
    expect(at(plan)).toStrictEqual(['A@5,3']);
  });

  test('puts the party of the other side of the map out of the way of nobody', () => {
    const plan = placePieces(openMap(11, 9), [standing(0, 0, 1, 'party')], [foe('A')], '');
    expect(at(plan)).toStrictEqual(['A@5,4']);
  });

  test('never puts a foe on the rock of the gallery, in the room it is asked for or out of it', () => {
    const gallery = room(galleryMap(), 'Cámara', [
      [24, 5],
      [25, 5],
      [24, 6],
      [25, 6],
    ]);
    const plan = placePieces(gallery, [], [foe('A'), foe('B')], 'Cámara');
    expect(at(plan)).toStrictEqual(['A@24,5', 'B@25,5']);
    const anywhere = placePieces(galleryMap(), [], [foe('A'), foe('B')], '');
    expect(at(anywhere)).toStrictEqual(['A@18,4', 'B@19,4']);
  });
});

describe('placing the people of a place', () => {
  const person = (label: string): WantedPiece => ({ ...foe(label), monsterId: null });
  const party = standing(1, 1, 1, 'party');
  /** Two rooms side by side, columns 0 to 5 and 6 to 11. */
  const walled = (map: GridMap, x: number) =>
    Array.from({ length: map.height }, (_, y) => y).reduce(
      (whole, y) => withWall(whole, { x, y }, { x: x + 1, y }),
      map,
    );
  const halves = () => walled(openMap(12, 6), 5);

  test('puts them where the party can walk to them, near it but not on top of it', () => {
    const plan = placeCast(halves(), [party], {
      name: '',
      foes: [foe('Gul')],
      people: [person('Brisa'), person('Tic')],
      foesLurk: false,
    });
    expect(at(plan)).toStrictEqual(['Brisa@5,1', 'Tic@1,5', 'Gul@5,2']);
    expect(plan.left).toStrictEqual([]);
  });

  test('never puts a foe on the cell of a person', () => {
    const map = onlyGround(openMap(12, 1), [
      [0, 0],
      [5, 0],
      [6, 0],
      [7, 0],
    ]);
    const plan = placeCast(map, [], {
      name: '',
      foes: [foe('Gul')],
      people: [person('Brisa')],
      foesLurk: false,
    });
    expect(at(plan)).toStrictEqual(['Brisa@5,0', 'Gul@6,0']);
    const near = placeCast(
      onlyGround(openMap(3, 1), [
        [0, 0],
        [1, 0],
        [2, 0],
      ]),
      [standing(0, 0, 1, 'party')],
      {
        name: '',
        foes: [foe('Gul')],
        people: [person('Brisa')],
        foesLurk: false,
      },
    );
    expect(at(near)).toStrictEqual(['Brisa@1,0', 'Gul@2,0']);
  });

  test('puts them with the foes where foes lurk, and when the party is not there', () => {
    const cast = { name: '', foes: [], people: [person('Brisa')] };
    const middle = ['Brisa@5,2'];
    expect(at(placeCast(halves(), [party], { ...cast, foesLurk: true }))).toStrictEqual(middle);
    expect(at(placeCast(halves(), [], { ...cast, foesLurk: false }))).toStrictEqual(middle);
    expect(at(placeCast(halves(), [standing(1, 1)], { ...cast, foesLurk: false }))).toStrictEqual(
      middle,
    );
  });

  test('puts elsewhere those who find no room by the party', () => {
    const map = walled(openMap(12, 1), 1);
    const plan = placeCast(map, [standing(0, 0, 1, 'party')], {
      name: '',
      foes: [],
      people: [person('Brisa'), person('Tic')],
      foesLurk: false,
    });
    expect(at(plan)).toStrictEqual(['Brisa@1,0', 'Tic@5,0']);
  });

  test('places no more than a paste can hold, the people first, and names the rest', () => {
    const many = (label: string, count: number, make: (name: string) => WantedPiece) =>
      Array.from({ length: count }, (_, n) => make(`${label}${n}`));
    const people = many('P', 3, person);
    const foes = many('F', MAX_PASTED_TOKENS, foe);
    const plan = placeCast(openMap(20, 20), [], { name: '', foes, people, foesLurk: true });
    expect(plan.placed).toHaveLength(MAX_PASTED_TOKENS);
    expect(plan.placed.slice(0, 3).map(({ label }) => label)).toStrictEqual(['P0', 'P1', 'P2']);
    expect(plan.left).toStrictEqual(foes.slice(-3));
    const crowd = many('P', MAX_PASTED_TOKENS + 1, person);
    expect(
      placeCast(openMap(20, 20), [], { name: '', foes: [], people: crowd, foesLurk: true }).left,
    ).toStrictEqual(crowd.slice(-1));
  });
});

describe('the room nearest to a cell', () => {
  test('is the cell itself when it is free, however near the party stands', () => {
    expect(roomNear(openMap(5, 5), [standing(2, 1, 1, 'party')], 'medium', { x: 2, y: 2 })).toEqual(
      {
        x: 2,
        y: 2,
      },
    );
    expect(roomNear(openMap(6, 6), [], 'large', { x: 3, y: 2 })).toEqual({ x: 3, y: 2 });
  });

  test('is beside it when somebody stands there, and on its side of a wall', () => {
    const map = withWall(openMap(3, 1), { x: 0, y: 0 }, { x: 1, y: 0 });
    expect(roomNear(map, [standing(1, 0)], 'medium', { x: 1, y: 0 })).toEqual({ x: 2, y: 0 });
  });

  test('is the nearest ground of the map when the cell is none', () => {
    const map = onlyGround(openMap(6, 1), [
      [0, 0],
      [4, 0],
    ]);
    expect(roomNear(map, [], 'medium', { x: 3, y: 0 })).toEqual({ x: 4, y: 0 });
  });

  test('is none off the map or when all is taken', () => {
    expect(roomNear(openMap(2, 2), [], 'medium', { x: 2, y: 0 })).toBeNull();
    expect(roomNear(openMap(1, 1), [standing(0, 0)], 'medium', { x: 0, y: 0 })).toBeNull();
  });
});
