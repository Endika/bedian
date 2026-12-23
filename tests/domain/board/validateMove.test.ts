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

  it('moves a large token one cell over its own footprint', () => {
    expect(run(openMap(6, 6), mover(1, 1, 2), cells([2, 1]))).toMatchObject({ ok: true, cost: 5 });
  });
});

describe('validateMove: out_of_bounds', () => {
  it.each<[string, Cell, Cell[], number]>([['left of the map', { x: 0, y: 2 }, cells([-1, 2]), 0]])(
    'refuses %s',
    (_name, start, path, step) => {
      expect(run(openMap(6, 6), mover(start.x, start.y), path)).toEqual(
        refused('out_of_bounds', step),
      );
    },
  );
});

describe('validateMove: not_adjacent', () => {
  it.each<[string, Cell[], number]>([['a jump after a good step', cells([3, 2], [5, 2]), 1]])(
    'refuses %s',
    (_name, path, step) => {
      expect(run(openMap(6, 6), mover(2, 2), path)).toEqual(refused('not_adjacent', step));
    },
  );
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

  it.each<[string, Edge]>([['an open door', { kind: 'door', state: 'open' }]])(
    'lets a token through %s',
    (_name, edge) => {
      const map = withEdge(openMap(6, 6), { x: 2, y: 2 }, { x: 3, y: 2 }, edge);
      expect(run(map, mover(2, 2), cells([3, 2]))).toMatchObject({ ok: true, cost: 5 });
    },
  );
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

  it.each<[string, Edge]>([['a hidden secret door', { kind: 'secretDoor', state: 'open' }]])(
    'refuses a diagonal past %s',
    (_name, edge) => {
      const map = withEdge(openMap(6, 6), { x: 2, y: 2 }, { x: 3, y: 2 }, edge);
      expect(run(map, mover(2, 2), cells([3, 3]))).toEqual(refused('corner_cut', 0));
    },
  );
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

  it('lets a size 3 and a size 4 token walk the open floor', () => {
    expect(run(openMap(8, 8), mover(0, 0, 3), cells([1, 1]))).toMatchObject({ ok: true, cost: 5 });
    expect(run(openMap(8, 8), mover(3, 3, 4), cells([4, 4]))).toMatchObject({ ok: true, cost: 5 });
    expect(run(openMap(8, 8), mover(4, 4, 4), cells([5, 5]))).toEqual(refused('out_of_bounds', 0));
  });
});

describe('validateMove: occupied', () => {
  const occupants = (...entries: [string, Allegiance][]) =>
    context({ occupants: new Map(entries) });

  it.each<[string, MapToken, Allegiance]>([['an ally', pawn('friend', 3, 2), 'party']])(
    'refuses to end on %s',
    (_name, other, side) => {
      const map = openMap(6, 6, [other]);
      expect(run(map, mover(2, 2), cells([3, 2]), occupants([other.id, side]))).toEqual(
        refused('occupied', 0),
      );
    },
  );

  it('walks through an ally but not onto it', () => {
    const map = openMap(6, 6, [pawn('friend', 3, 2)]);
    const ctx = occupants(['friend', 'party']);
    expect(run(map, mover(2, 2), cells([3, 2], [4, 2]), ctx)).toMatchObject({ ok: true, cost: 10 });
    expect(run(map, mover(2, 2), cells([3, 2]), ctx)).toEqual(refused('occupied', 0));
  });
});

describe('validateMove: blocked_by_creature', () => {
  const foe = (other: MapToken) =>
    context({ remainingFeet: 100, occupants: new Map([[other.id, 'foe']]) });

  it.each<[string, SizeCategory, SizeCategory, 'free' | 'difficult' | 'blocked']>([
    ['a Medium creature, for a Large one', 'large', 'medium', 'blocked'],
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

  describe('too_far', () => {
    const line = cells([1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0]);

    it.each<[string, number, number, boolean]>([['exactly the remaining movement', 6, 30, true]])(
      '%s',
      (_name, squares, remainingFeet, fits) => {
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
      },
    );
  });

  describe('which rule speaks first on a step', () => {
    it('says out of bounds before anything else', () => {
      expect(run(openMap(6, 6), mover(5, 5), cells([7, 5]))).toEqual(refused('out_of_bounds', 0));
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
  it.each([Number.NaN])('lets no step through with %s feet left', (remainingFeet) => {
    expect(run(openMap(6, 6), mover(0, 0), cells([1, 0]), context({ remainingFeet }))).toEqual(
      refused('too_far', 0),
    );
  });
});

describe('validateMove: a token that is not on the map', () => {
  it.each<[string, MapToken]>([['a token on half a cell', mover(0.5, 0)]])(
    'refuses %s without throwing',
    (_name, token) => {
      const map = openMap(3, 3);
      expect(run(map, token, [])).toEqual(refused('out_of_bounds', 0));
      expect(run(map, token, cells([1, 1]))).toEqual(refused('out_of_bounds', 0));
    },
  );
});
