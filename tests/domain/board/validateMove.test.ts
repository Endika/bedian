import { describe, expect, it } from 'vitest';
import type { Cell } from '../../../src/domain/board/edges';
import {
  type Edge,
  FOOTPRINT_OF,
  type GridMap,
  type MapToken,
  type SizeCategory,
} from '../../../src/domain/board/GridMap';
import { type MoveReason, moveError } from '../../../src/domain/board/MoveError';
import { validateMove } from '../../../src/domain/board/validateMove';
import type { Allegiance } from '../../../src/domain/mechanics/MovementPolicy';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { context, mover, openMap, pawn, withEdge, withTerrain, withWall } from './moveFixtures';

const run = (map: GridMap, token: MapToken, path: Cell[], ctx = context()) =>
  validateMove(map, token, path, srdMovement, ctx);
const cells = (...pairs: [number, number][]): Cell[] => pairs.map(([x, y]) => ({ x, y }));
const refused = (reason: MoveReason, step: number) => ({
  ok: false,
  error: moveError(reason, step),
});

describe('validateMove: a good move', () => {
  it('costs nothing and stays put when the path is empty', () => {
    expect(run(openMap(6, 6), mover(2, 2), [])).toEqual({ ok: true, cost: 0, end: { x: 2, y: 2 } });
  });

  it('adds 5 feet a square, diagonals included, and ends on the last cell', () => {
    const path = cells([1, 0], [2, 1], [2, 2], [1, 2]);
    expect(run(openMap(6, 6), mover(0, 0), path)).toEqual({
      ok: true,
      cost: 20,
      end: { x: 1, y: 2 },
    });
  });

  it('may step back onto the cell it just left', () => {
    expect(run(openMap(6, 6), mover(0, 0), cells([1, 0], [0, 0]))).toMatchObject({
      ok: true,
      cost: 10,
    });
  });

  it('moves a large token one cell over its own footprint', () => {
    expect(run(openMap(6, 6), mover(1, 1, 2), cells([2, 1]))).toMatchObject({ ok: true, cost: 5 });
  });

  it('does not touch the map or the token', () => {
    const map = openMap(6, 6, [pawn('orc', 4, 4)]);
    const before = structuredClone(map);
    run(map, mover(0, 0), cells([1, 0]));
    expect(map).toEqual(before);
  });
});

describe('validateMove: out_of_bounds', () => {
  it.each<[string, Cell, Cell[], number]>([
    ['left of the map', { x: 0, y: 2 }, cells([-1, 2]), 0],
    ['above the map', { x: 2, y: 0 }, cells([2, -1]), 0],
    ['right of the map', { x: 5, y: 2 }, cells([6, 2]), 0],
    ['below the map', { x: 2, y: 5 }, cells([2, 6]), 0],
    ['far away, which is out before it is not adjacent', { x: 0, y: 0 }, cells([40, 40]), 0],
    ['a half cell', { x: 0, y: 0 }, cells([0.5, 0]), 0],
    ['a half row', { x: 0, y: 0 }, cells([0, 0.5]), 0],
    ['on the second step', { x: 4, y: 0 }, cells([5, 0], [6, 0]), 1],
  ])('refuses %s', (_name, start, path, step) => {
    expect(run(openMap(6, 6), mover(start.x, start.y), path)).toEqual(
      refused('out_of_bounds', step),
    );
  });

  it('measures a large token by its whole footprint', () => {
    expect(run(openMap(6, 6), mover(3, 0, 2), cells([4, 0]))).toMatchObject({ ok: true });
    expect(run(openMap(6, 6), mover(4, 0, 2), cells([5, 0]))).toEqual(refused('out_of_bounds', 0));
    expect(run(openMap(6, 6), mover(0, 3, 2), cells([0, 4]))).toMatchObject({ ok: true });
    expect(run(openMap(6, 6), mover(0, 4, 2), cells([0, 5]))).toEqual(refused('out_of_bounds', 0));
  });
});

describe('validateMove: not_adjacent', () => {
  it.each<[string, Cell[], number]>([
    ['staying on the same cell', cells([2, 2]), 0],
    ['two cells away on a row', cells([4, 2]), 0],
    ['two cells away on a column', cells([2, 4]), 0],
    ['a knight move', cells([3, 4]), 0],
    ['a jump after a good step', cells([3, 2], [5, 2]), 1],
  ])('refuses %s', (_name, path, step) => {
    expect(run(openMap(6, 6), mover(2, 2), path)).toEqual(refused('not_adjacent', step));
  });
});

describe('validateMove: blocked_by_wall', () => {
  const blockers: [string, Edge][] = [
    ['a wall', { kind: 'wall' }],
    ['a window', { kind: 'window' }],
    ['a closed door', { kind: 'door', state: 'closed' }],
    ['a locked door', { kind: 'door', state: 'locked' }],
    ['a secret door that is still hidden, closed', { kind: 'secretDoor', state: 'closed' }],
    ['a secret door that is still hidden, locked', { kind: 'secretDoor', state: 'locked' }],
    [
      'a secret door that is still hidden, though marked open',
      { kind: 'secretDoor', state: 'open' },
    ],
  ];
  const sides: [string, Cell, Cell][] = [
    ['east', { x: 2, y: 2 }, { x: 3, y: 2 }],
    ['west', { x: 2, y: 2 }, { x: 1, y: 2 }],
    ['south', { x: 2, y: 2 }, { x: 2, y: 3 }],
    ['north', { x: 2, y: 2 }, { x: 2, y: 1 }],
  ];

  for (const [what, edge] of blockers) {
    it.each(sides)(`refuses ${what} to the %s`, (_side, from, to) => {
      const map = withEdge(openMap(6, 6), from, to, edge);
      expect(run(map, mover(from.x, from.y), [to])).toEqual(refused('blocked_by_wall', 0));
    });
  }

  it.each<[string, Edge]>([
    ['an open door', { kind: 'door', state: 'open' }],
    ['no edge', { kind: 'none' }],
  ])('lets a token through %s', (_name, edge) => {
    const map = withEdge(openMap(6, 6), { x: 2, y: 2 }, { x: 3, y: 2 }, edge);
    expect(run(map, mover(2, 2), cells([3, 2]))).toMatchObject({ ok: true, cost: 5 });
  });

  it('refuses a closed door and then lets the same token through once it is open', () => {
    const closed = withEdge(
      openMap(6, 6),
      { x: 2, y: 2 },
      { x: 2, y: 3 },
      { kind: 'door', state: 'closed' },
    );
    const open = withEdge(
      openMap(6, 6),
      { x: 2, y: 2 },
      { x: 2, y: 3 },
      { kind: 'door', state: 'open' },
    );
    expect(run(closed, mover(2, 2), cells([2, 3]))).toEqual(refused('blocked_by_wall', 0));
    expect(run(open, mover(2, 2), cells([2, 3]))).toMatchObject({ ok: true });
  });

  it('is not stopped by a wall on another side of the cell', () => {
    let map = openMap(6, 6);
    for (const to of [
      { x: 1, y: 2 },
      { x: 2, y: 1 },
      { x: 2, y: 3 },
    ])
      map = withWall(map, { x: 2, y: 2 }, to);
    expect(run(map, mover(2, 2), cells([3, 2]))).toMatchObject({ ok: true });
  });

  it('reports the step that meets the wall', () => {
    const map = withWall(openMap(6, 6), { x: 3, y: 2 }, { x: 4, y: 2 });
    expect(run(map, mover(2, 2), cells([3, 2], [4, 2]))).toEqual(refused('blocked_by_wall', 1));
  });

  it('refuses a wall that would end up in the middle of a large token', () => {
    const map = withWall(openMap(6, 6), { x: 3, y: 1 }, { x: 3, y: 2 });
    expect(run(map, mover(0, 1, 2), cells([1, 1]))).toMatchObject({ ok: true });
    expect(run(map, mover(1, 1, 2), cells([2, 1]))).toEqual(refused('blocked_by_wall', 0));
    const vertical = withWall(openMap(6, 6), { x: 3, y: 2 }, { x: 4, y: 2 });
    expect(run(vertical, mover(2, 1, 2), cells([3, 1]))).toEqual(refused('blocked_by_wall', 0));
  });
});

describe('validateMove: corner_cut', () => {
  // A diagonal from (2,2) by (dx,dy): the four edges around the corner, as pairs of cells.
  const diagonals: [string, number, number][] = [
    ['south east', 1, 1],
    ['south west', -1, 1],
    ['north east', 1, -1],
    ['north west', -1, -1],
  ];

  for (const [name, dx, dy] of diagonals) {
    const from = { x: 2, y: 2 };
    const to = { x: 2 + dx, y: 2 + dy };
    const around: [string, Cell, Cell][] = [
      ['the side of the start along x', from, { x: to.x, y: from.y }],
      ['the side of the start along y', from, { x: from.x, y: to.y }],
      ['the side of the end along x', { x: from.x, y: to.y }, to],
      ['the side of the end along y', { x: to.x, y: from.y }, to],
    ];
    it.each(around)(`refuses the ${name} diagonal with a wall on only %s`, (_side, a, b) => {
      expect(run(withWall(openMap(6, 6), a, b), mover(2, 2), [to])).toEqual(
        refused('corner_cut', 0),
      );
    });

    it(`lets the ${name} diagonal through when the corner is clear`, () => {
      expect(run(openMap(6, 6), mover(2, 2), [to])).toMatchObject({ ok: true, cost: 5 });
    });
  }

  it.each<[string, Edge]>([
    ['a window', { kind: 'window' }],
    ['a closed door', { kind: 'door', state: 'closed' }],
    ['a hidden secret door', { kind: 'secretDoor', state: 'open' }],
  ])('refuses a diagonal past %s', (_name, edge) => {
    const map = withEdge(openMap(6, 6), { x: 2, y: 2 }, { x: 3, y: 2 }, edge);
    expect(run(map, mover(2, 2), cells([3, 3]))).toEqual(refused('corner_cut', 0));
  });

  it('lets a diagonal pass an open door at the corner', () => {
    const map = withEdge(
      openMap(6, 6),
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { kind: 'door', state: 'open' },
    );
    expect(run(map, mover(2, 2), cells([3, 3]))).toMatchObject({ ok: true });
  });

  it('is not bothered by walls that are not around the corner', () => {
    let map = withWall(openMap(6, 6), { x: 2, y: 1 }, { x: 2, y: 2 });
    map = withWall(map, { x: 1, y: 2 }, { x: 2, y: 2 });
    map = withWall(map, { x: 3, y: 3 }, { x: 4, y: 3 });
    expect(run(map, mover(2, 2), cells([3, 3]))).toMatchObject({ ok: true });
  });

  it('does not let a large token cut a corner on any lane of its sides', () => {
    for (const [a, b] of [
      [
        { x: 2, y: 1 },
        { x: 3, y: 1 },
      ],
      [
        { x: 2, y: 2 },
        { x: 3, y: 2 },
      ],
      [
        { x: 1, y: 2 },
        { x: 1, y: 3 },
      ],
    ]) {
      expect(
        run(withWall(openMap(6, 6), a as Cell, b as Cell), mover(1, 1, 2), cells([2, 2])),
      ).toEqual(refused('corner_cut', 0));
    }
    const outside = withWall(openMap(6, 6), { x: 1, y: 3 }, { x: 1, y: 4 });
    expect(run(outside, mover(1, 1, 2), cells([2, 2]))).toMatchObject({ ok: true });
  });
});

describe('validateMove: large tokens in a corridor', () => {
  // Row 2 of an 8 by 5 map is a corridor from x = 3 to the east edge, walled above and below.
  const corridor = (): GridMap => {
    let map = openMap(8, 5);
    for (let x = 3; x < 8; x++) {
      map = withWall(map, { x, y: 1 }, { x, y: 2 });
      map = withWall(map, { x, y: 2 }, { x, y: 3 });
    }
    return map;
  };

  it('lets a small token walk the whole corridor', () => {
    const path = cells([1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2]);
    expect(run(corridor(), mover(0, 2), path, context({ remainingFeet: 35 }))).toMatchObject({
      ok: true,
      cost: 35,
    });
  });

  it('stops a size 2 token at the mouth, where the walls would cut it in half', () => {
    const map = corridor();
    expect(run(map, mover(0, 2, 2), cells([1, 2]))).toMatchObject({ ok: true });
    expect(run(map, mover(1, 2, 2), cells([2, 2]))).toEqual(refused('blocked_by_wall', 0));
  });

  it('stops a size 2 token that only has the corridor on one of its lanes', () => {
    expect(run(corridor(), mover(0, 1, 2), cells([1, 1]))).toMatchObject({ ok: true });
    expect(run(corridor(), mover(1, 1, 2), cells([2, 1]))).toEqual(refused('blocked_by_wall', 0));
  });

  it('refuses the lane of a large token that meets a wall on its leading side', () => {
    const map = withWall(openMap(6, 6), { x: 2, y: 2 }, { x: 3, y: 2 });
    expect(run(map, mover(1, 1, 2), cells([2, 1]))).toEqual(refused('blocked_by_wall', 0));
    const upper = withWall(openMap(6, 6), { x: 2, y: 1 }, { x: 3, y: 1 });
    expect(run(upper, mover(1, 1, 2), cells([2, 1]))).toEqual(refused('blocked_by_wall', 0));
    const lowerLane = withWall(openMap(6, 6), { x: 1, y: 2 }, { x: 1, y: 3 });
    expect(run(lowerLane, mover(1, 1, 2), cells([1, 2]))).toEqual(refused('blocked_by_wall', 0));
    const leftLane = withWall(openMap(6, 6), { x: 1, y: 1 }, { x: 0, y: 1 });
    expect(run(leftLane, mover(1, 1, 2), cells([0, 1]))).toEqual(refused('blocked_by_wall', 0));
    const upLane = withWall(openMap(6, 6), { x: 2, y: 1 }, { x: 2, y: 0 });
    expect(run(upLane, mover(1, 1, 2), cells([1, 0]))).toEqual(refused('blocked_by_wall', 0));
  });

  it('lets a size 3 and a size 4 token walk the open floor', () => {
    expect(run(openMap(8, 8), mover(0, 0, 3), cells([1, 1]))).toMatchObject({ ok: true, cost: 5 });
    expect(run(openMap(8, 8), mover(3, 3, 4), cells([4, 4]))).toMatchObject({ ok: true, cost: 5 });
    expect(run(openMap(8, 8), mover(4, 4, 4), cells([5, 5]))).toEqual(refused('out_of_bounds', 0));
  });
});

describe('validateMove: occupied', () => {
  const occupants = (...entries: [string, Allegiance][]) =>
    context({ occupants: new Map(entries) });

  it.each<[string, MapToken, Allegiance]>([
    ['an ally', pawn('friend', 3, 2), 'party'],
    ['an enemy of the same size', pawn('orc', 3, 2), 'foe'],
    ['a tiny enemy beside a large one', pawn('ogre', 3, 2, 3), 'foe'],
  ])('refuses to end on %s', (_name, other, side) => {
    const map = openMap(6, 6, [other]);
    expect(run(map, mover(2, 2), cells([3, 2]), occupants([other.id, side]))).toEqual(
      refused('occupied', 0),
    );
  });

  it('refuses to end with only a corner of the footprint on someone', () => {
    const map = openMap(6, 6, [pawn('friend', 4, 4)]);
    expect(run(map, mover(2, 2, 2), cells([3, 3]), occupants(['friend', 'party']))).toEqual(
      refused('occupied', 0),
    );
  });

  it('lets a token end beside someone and refuses it for a footprint one cell too wide', () => {
    const map = openMap(6, 6, [pawn('friend', 4, 2)]);
    const ctx = occupants(['friend', 'party']);
    expect(run(map, mover(2, 2), cells([3, 2]), ctx)).toMatchObject({ ok: true });
    expect(run(map, mover(2, 2, 2), cells([3, 2]), ctx)).toEqual(refused('occupied', 0));
  });

  it('walks through an ally but not onto it', () => {
    const map = openMap(6, 6, [pawn('friend', 3, 2)]);
    const ctx = occupants(['friend', 'party']);
    expect(run(map, mover(2, 2), cells([3, 2], [4, 2]), ctx)).toMatchObject({ ok: true, cost: 10 });
    expect(run(map, mover(2, 2), cells([3, 2]), ctx)).toEqual(refused('occupied', 0));
  });

  it('is not blocked by itself', () => {
    const map = openMap(6, 6, [mover(2, 2)]);
    expect(run(map, mover(2, 2), cells([3, 2]))).toMatchObject({ ok: true });
  });

  it('judges allies by the side of the mover', () => {
    const map = openMap(6, 6, [pawn('orc', 3, 2)]);
    const orcs = context({ allegiance: 'foe', occupants: new Map([['orc', 'foe']]) });
    expect(run(map, mover(2, 2), cells([3, 2], [4, 2]), orcs)).toMatchObject({ ok: true });
    const heroes = context({ allegiance: 'party', occupants: new Map([['orc', 'foe']]) });
    expect(run(map, mover(2, 2), cells([3, 2], [4, 2]), heroes)).toEqual(
      refused('blocked_by_creature', 0),
    );
  });
});

describe('validateMove: blocked_by_creature', () => {
  const foe = (other: MapToken) =>
    context({ remainingFeet: 100, occupants: new Map([[other.id, 'foe']]) });

  it.each<[string, SizeCategory, SizeCategory, 'free' | 'difficult' | 'blocked']>([
    ['the same size', 'medium', 'medium', 'blocked'],
    ['one category larger', 'medium', 'large', 'blocked'],
    ['one category smaller', 'huge', 'large', 'blocked'],
    ['a Small creature, for a Medium one', 'medium', 'small', 'blocked'],
    ['a Medium creature, for a Large one', 'large', 'medium', 'blocked'],
    ['two categories larger', 'medium', 'huge', 'difficult'],
    ['four categories larger', 'small', 'gargantuan', 'difficult'],
    ['a Small creature, for a Large one', 'large', 'small', 'difficult'],
    ['a Small creature, for a Huge one', 'huge', 'small', 'difficult'],
    ['a Tiny creature, for a Large one', 'large', 'tiny', 'free'],
    ['a Tiny creature, for a Medium one', 'medium', 'tiny', 'free'],
    ['a Tiny creature, for a Gargantuan one', 'gargantuan', 'tiny', 'free'],
  ])('crosses an enemy of %s: %s -> %s', (_name, moverCategory, enemyCategory, outcome) => {
    const moverSize = FOOTPRINT_OF[moverCategory];
    const enemySize = FOOTPRINT_OF[enemyCategory];
    const enemy = pawn('orc', 4, 4, enemySize, enemyCategory);
    const map = openMap(12, 12, [enemy]);
    const steps = enemySize + moverSize;
    const path = Array.from({ length: steps }, (_, step) => ({ x: 5 - moverSize + step, y: 4 }));
    const result = run(map, mover(4 - moverSize, 4, moverSize, moverCategory), path, foe(enemy));
    const slowSteps = steps - 1;
    expect(result).toEqual(
      outcome === 'blocked'
        ? refused('blocked_by_creature', 0)
        : {
            ok: true,
            cost: 5 * steps + (outcome === 'difficult' ? 5 * slowSteps : 0),
            end: { x: 4 + enemySize, y: 4 },
          },
    );
  });

  it('charges difficult terrain for a hostile ogre in a 5 by 3 room, and nothing on the free squares', () => {
    const ogre = pawn('ogre', 1, 0, 3, 'huge');
    const map = openMap(5, 3, [ogre]);
    const path = cells([1, 1], [2, 1], [3, 1], [4, 1]);
    expect(
      run(
        map,
        mover(0, 1),
        path,
        context({ remainingFeet: 35, occupants: new Map([['ogre', 'foe']]) }),
      ),
    ).toEqual({
      ok: true,
      cost: 35,
      end: { x: 4, y: 1 },
    });
    expect(
      run(
        map,
        mover(0, 1),
        path,
        context({ remainingFeet: 34, occupants: new Map([['ogre', 'foe']]) }),
      ),
    ).toEqual(refused('too_far', 3));
  });

  it('charges the worse of terrain and a crowded space, not both', () => {
    const ogre = pawn('ogre', 1, 0, 3, 'huge');
    const map = withTerrain(openMap(5, 3, [ogre]), { x: 2, y: 1 }, 'water');
    const path = cells([1, 1], [2, 1], [3, 1], [4, 1]);
    expect(run(map, mover(0, 1), path, foe(ogre))).toMatchObject({ ok: true, cost: 35 });
  });

  it('crosses a hostile Small creature as a Large token, at double cost, and a Tiny one at plain cost', () => {
    const path = cells([3, 4], [4, 4], [5, 4]);
    const small = pawn('imp', 4, 4, 1, 'small');
    const tiny = pawn('rat', 4, 4, 1, 'tiny');
    const large = mover(2, 4, 2);
    expect(
      run(openMap(8, 8, [small]), large, path, context({ occupants: new Map([['imp', 'foe']]) })),
    ).toEqual({
      ok: true,
      cost: 25,
      end: { x: 5, y: 4 },
    });
    expect(
      run(openMap(8, 8, [tiny]), large, path, context({ occupants: new Map([['rat', 'foe']]) })),
    ).toEqual({
      ok: true,
      cost: 15,
      end: { x: 5, y: 4 },
    });
  });

  it('refuses to walk through a same-size enemy on the way', () => {
    const enemy = pawn('orc', 3, 2);
    expect(run(openMap(8, 8, [enemy]), mover(2, 2), cells([3, 2], [4, 2]), foe(enemy))).toEqual(
      refused('blocked_by_creature', 0),
    );
  });

  it('treats a token the context does not know as an enemy', () => {
    const stranger = pawn('stranger', 3, 2);
    expect(run(openMap(8, 8, [stranger]), mover(2, 2), cells([3, 2], [4, 2]))).toEqual(
      refused('blocked_by_creature', 0),
    );
  });
});

describe('validateMove: terrain and cost', () => {
  it('costs double on difficult terrain and on water', () => {
    expect(
      run(withTerrain(openMap(6, 6), { x: 1, y: 0 }, 'difficult'), mover(0, 0), cells([1, 0])),
    ).toMatchObject({ cost: 10 });
    expect(
      run(withTerrain(openMap(6, 6), { x: 1, y: 0 }, 'water'), mover(0, 0), cells([1, 0])),
    ).toMatchObject({ cost: 10 });
  });

  it('charges the terrain of the square entered, not the one left', () => {
    const map = withTerrain(openMap(6, 6), { x: 0, y: 0 }, 'difficult');
    expect(run(map, mover(0, 0), cells([1, 0]))).toMatchObject({ cost: 5 });
    expect(run(map, mover(1, 0), cells([0, 0]))).toMatchObject({ cost: 10 });
  });

  it('charges a diagonal onto difficult terrain double too', () => {
    expect(
      run(withTerrain(openMap(6, 6), { x: 1, y: 1 }, 'difficult'), mover(0, 0), cells([1, 1])),
    ).toMatchObject({ cost: 10 });
  });

  it('refuses impassable terrain, in the middle of a path or at its end', () => {
    const map = withTerrain(openMap(6, 6), { x: 2, y: 0 }, 'impassable');
    expect(run(map, mover(0, 0), cells([1, 0], [2, 0], [3, 0]))).toEqual(
      refused('impassable_terrain', 1),
    );
    expect(run(map, mover(1, 0), cells([2, 0]))).toEqual(refused('impassable_terrain', 0));
  });

  it('prices a large token by the worst cell of its new footprint', () => {
    const map = withTerrain(openMap(6, 6), { x: 3, y: 2 }, 'difficult');
    expect(run(map, mover(1, 1, 2), cells([2, 1]))).toMatchObject({ cost: 10 });
    expect(run(map, mover(0, 1, 2), cells([1, 1]))).toMatchObject({ cost: 5 });
    const rock = withTerrain(openMap(6, 6), { x: 3, y: 2 }, 'impassable');
    expect(run(rock, mover(1, 1, 2), cells([2, 1]))).toEqual(refused('impassable_terrain', 0));
  });

  describe('too_far', () => {
    const line = cells([1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0]);

    it.each<[string, number, number, boolean]>([
      ['exactly the remaining movement', 6, 30, true],
      ['5 feet over the remaining movement', 7, 30, false],
      ['one square with just 5 feet left', 1, 5, true],
      ['one square with 4 feet left', 1, 4, false],
      ['one square with nothing left', 1, 0, false],
    ])('%s', (_name, squares, remainingFeet, fits) => {
      const result = run(
        openMap(10, 3),
        mover(0, 0),
        line.slice(0, squares),
        context({ remainingFeet }),
      );
      expect(result).toEqual(
        fits
          ? { ok: true, cost: squares * 5, end: line[squares - 1] }
          : refused('too_far', Math.min(squares, Math.floor(remainingFeet / 5) + 1) - 1),
      );
    });

    it('reaches the speed limit on difficult terrain and not a foot beyond', () => {
      const map = withTerrain(
        withTerrain(openMap(10, 3), { x: 2, y: 0 }, 'difficult'),
        { x: 3, y: 0 },
        'water',
      );
      expect(
        run(map, mover(0, 0), cells([1, 0], [2, 0], [3, 0]), context({ remainingFeet: 25 })),
      ).toMatchObject({
        ok: true,
        cost: 25,
      });
      expect(
        run(map, mover(0, 0), cells([1, 0], [2, 0], [3, 0]), context({ remainingFeet: 20 })),
      ).toEqual(refused('too_far', 2));
      expect(
        run(map, mover(0, 0), cells([1, 0], [2, 0]), context({ remainingFeet: 15 })),
      ).toMatchObject({ ok: true, cost: 15 });
      expect(run(map, mover(0, 0), cells([1, 0], [2, 0]), context({ remainingFeet: 14 }))).toEqual(
        refused('too_far', 1),
      );
    });

    it('lets a difficult square use up exactly the movement left', () => {
      const map = withTerrain(openMap(6, 6), { x: 1, y: 0 }, 'difficult');
      expect(run(map, mover(0, 0), cells([1, 0]), context({ remainingFeet: 10 }))).toMatchObject({
        ok: true,
        cost: 10,
      });
      expect(run(map, mover(0, 0), cells([1, 0]), context({ remainingFeet: 5 }))).toEqual(
        refused('too_far', 0),
      );
    });

    it('counts a cost that is paid by a map with bigger cells', () => {
      const map = { ...openMap(6, 6), cellFeet: 10 };
      expect(
        run(map, mover(0, 0), cells([1, 0], [2, 0]), context({ remainingFeet: 20 })),
      ).toMatchObject({ ok: true, cost: 20 });
      expect(run(map, mover(0, 0), cells([1, 0], [2, 0]), context({ remainingFeet: 15 }))).toEqual(
        refused('too_far', 1),
      );
    });
  });

  describe('which rule speaks first on a step', () => {
    it('says out of bounds before anything else', () => {
      expect(run(openMap(6, 6), mover(5, 5), cells([7, 5]))).toEqual(refused('out_of_bounds', 0));
    });

    it('says wall before terrain', () => {
      const map = withTerrain(
        withWall(openMap(6, 6), { x: 0, y: 0 }, { x: 1, y: 0 }),
        { x: 1, y: 0 },
        'impassable',
      );
      expect(run(map, mover(0, 0), cells([1, 0]))).toEqual(refused('blocked_by_wall', 0));
    });

    it('says terrain before a creature', () => {
      const map = withTerrain(openMap(6, 6, [pawn('orc', 1, 0)]), { x: 1, y: 0 }, 'impassable');
      expect(run(map, mover(0, 0), cells([1, 0]))).toEqual(refused('impassable_terrain', 0));
    });

    it('says occupied before too far', () => {
      const map = openMap(6, 6, [pawn('orc', 1, 0)]);
      expect(run(map, mover(0, 0), cells([1, 0]), context({ remainingFeet: 0 }))).toEqual(
        refused('occupied', 0),
      );
    });
  });
});

describe('validateMove: corners filled by terrain', () => {
  const diagonals: [string, Cell, Cell, Cell, Cell][] = [
    ['south east', { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 2, y: 1 }, { x: 1, y: 2 }],
    ['south west', { x: 1, y: 1 }, { x: 0, y: 2 }, { x: 0, y: 1 }, { x: 1, y: 2 }],
    ['north east', { x: 1, y: 1 }, { x: 2, y: 0 }, { x: 2, y: 1 }, { x: 1, y: 0 }],
    ['north west', { x: 1, y: 1 }, { x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 0 }],
  ];

  for (const [name, from, to, sideX, sideY] of diagonals) {
    it.each([
      ['the cell beside the start along x', sideX],
      ['the cell beside the start along y', sideY],
    ])(`refuses the ${name} diagonal past an impassable %s`, (_side, pillar) => {
      const map = withTerrain(openMap(3, 3), pillar, 'impassable');
      expect(run(map, mover(from.x, from.y), [to])).toEqual(refused('corner_cut', 0));
    });

    it(`refuses the ${name} diagonal between two pillars`, () => {
      const map = withTerrain(withTerrain(openMap(3, 3), sideX, 'impassable'), sideY, 'impassable');
      expect(run(map, mover(from.x, from.y), [to])).toEqual(refused('corner_cut', 0));
    });

    it(`says impassable terrain, not a cut corner, when the ${name} destination is the obstacle`, () => {
      const map = withTerrain(openMap(3, 3), to, 'impassable');
      expect(run(map, mover(from.x, from.y), [to])).toEqual(refused('impassable_terrain', 0));
    });
  }

  it('lets a diagonal pass difficult terrain and water at the corner, at its own price', () => {
    const rough = withTerrain(
      withTerrain(openMap(3, 3), { x: 1, y: 0 }, 'difficult'),
      { x: 0, y: 1 },
      'water',
    );
    expect(run(rough, mover(0, 0), cells([1, 1]))).toMatchObject({ ok: true, cost: 5 });
  });

  it('refuses a wall at the corner and a pillar at the corner alike, with the same message', () => {
    const wall = run(
      withWall(openMap(3, 3), { x: 0, y: 0 }, { x: 1, y: 0 }),
      mover(0, 0),
      cells([1, 1]),
    );
    const pillar = run(
      withTerrain(openMap(3, 3), { x: 1, y: 0 }, 'impassable'),
      mover(0, 0),
      cells([1, 1]),
    );
    expect(wall).toEqual(pillar);
  });

  it('judges a large token by the cells that it newly covers, leaving out those of its destination', () => {
    const at = (x: number, y: number) => withTerrain(openMap(5, 5), { x, y }, 'impassable');
    expect(run(at(2, 0), mover(0, 0, 2), cells([1, 1]))).toEqual(refused('corner_cut', 0));
    expect(run(at(0, 2), mover(0, 0, 2), cells([1, 1]))).toEqual(refused('corner_cut', 0));
    expect(run(at(2, 1), mover(0, 0, 2), cells([1, 1]))).toEqual(refused('impassable_terrain', 0));
    expect(run(at(1, 2), mover(0, 0, 2), cells([1, 1]))).toEqual(refused('impassable_terrain', 0));
    expect(run(at(3, 3), mover(0, 0, 2), cells([1, 1]))).toMatchObject({ ok: true });
  });
});

describe('validateMove: movement that is not a usable number', () => {
  it.each([Number.NaN, -5, Number.NEGATIVE_INFINITY, -0.5])(
    'lets no step through with %s feet left',
    (remainingFeet) => {
      expect(run(openMap(6, 6), mover(0, 0), cells([1, 0]), context({ remainingFeet }))).toEqual(
        refused('too_far', 0),
      );
    },
  );

  it('lets any number of steps through with unlimited movement', () => {
    const path = cells([1, 0], [2, 0], [3, 0]);
    expect(
      run(openMap(6, 6), mover(0, 0), path, context({ remainingFeet: Number.POSITIVE_INFINITY })),
    ).toMatchObject({
      ok: true,
      cost: 15,
    });
  });
});

describe('validateMove: a token that is not on the map', () => {
  it.each<[string, MapToken]>([
    ['a size 2 token whose footprint leaves the map', mover(2, 2, 2)],
    ['a token to the left of the map', mover(-1, 0)],
    ['a token below the map', mover(0, 3)],
    ['a token on half a cell', mover(0.5, 0)],
    ['a token on half a row', mover(0, 0.5)],
  ])('refuses %s without throwing', (_name, token) => {
    const map = openMap(3, 3);
    expect(run(map, token, [])).toEqual(refused('out_of_bounds', 0));
    expect(run(map, token, cells([1, 1]))).toEqual(refused('out_of_bounds', 0));
  });
});
