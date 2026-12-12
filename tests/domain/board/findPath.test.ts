import { describe, expect, it, vi } from 'vitest';
import type { Cell } from '../../../src/domain/board/edges';
import { emptyEdges } from '../../../src/domain/board/edges';
import { type Entry, Frontier, findPath } from '../../../src/domain/board/findPath';
import type {
  Edge,
  GridMap,
  MapToken,
  SizeCategory,
  Terrain,
} from '../../../src/domain/board/GridMap';
import type { MoveContext } from '../../../src/domain/board/moveStep';
import { validateMove } from '../../../src/domain/board/validateMove';
import type { Allegiance } from '../../../src/domain/mechanics/MovementPolicy';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import type { Rng } from '../../../src/domain/shared/Rng';
import { seededRng } from '../../../src/domain/shared/seededRng';
import { context, mover, openMap, pawn, withTerrain, withWall } from './moveFixtures';

const find = (map: GridMap, token: MapToken, goal: Cell, ctx = context()) =>
  findPath(map, token, goal, srdMovement, ctx);
const flat = (path: readonly Cell[]): string => path.map(({ x, y }) => `${x},${y}`).join(' ');

describe('findPath', () => {
  it('stays put at no cost when the goal is where the token is', () => {
    expect(find(openMap(6, 6), mover(2, 2), { x: 2, y: 2 })).toEqual({ path: [], cost: 0 });
  });

  it('stays put at no cost even on ground that cannot be crossed', () => {
    const map = withTerrain(openMap(6, 6), { x: 2, y: 2 }, 'impassable');
    expect(find(map, mover(2, 2), { x: 2, y: 2 })).toEqual({ path: [], cost: 0 });
  });

  it('crosses open ground in king moves, 5 feet a square', () => {
    const route = find(openMap(8, 8), mover(0, 0), { x: 5, y: 3 });
    expect(route?.cost).toBe(25);
    expect(route?.path).toHaveLength(5);
  });

  it('breaks ties the same way every time: closest to the goal first, then the lowest cell', () => {
    const map = openMap(6, 6);
    const route = find(map, mover(0, 0), { x: 2, y: 1 });
    expect(flat(route?.path ?? [])).toBe('1,0 2,1');
    expect(find(map, mover(0, 0), { x: 2, y: 1 })).toEqual(route);
    expect(flat(find(map, mover(0, 0), { x: 0, y: 2 })?.path ?? [])).toBe('0,1 0,2');
    expect(flat(find(map, mover(3, 3), { x: 1, y: 1 })?.path ?? [])).toBe('2,2 1,1');
  });

  it('tries the neighbours in a fixed order, so equal routes always resolve the same way', () => {
    const map = withTerrain(openMap(4, 4), { x: 1, y: 1 }, 'difficult');
    expect(flat(find(map, mover(1, 0), { x: 1, y: 2 })?.path ?? [])).toBe('2,1 1,2');
    expect(flat(find(map, mover(0, 1), { x: 3, y: 0 })?.path ?? [])).toBe('1,0 2,0 3,0');
  });

  it('moves a large token one cell over its own footprint', () => {
    expect(find(openMap(6, 6), mover(1, 1, 2), { x: 2, y: 1 })?.cost).toBe(5);
  });

  it('walks around a wall', () => {
    let map = openMap(6, 6);
    for (let y = 0; y < 4; y++) map = withWall(map, { x: 2, y }, { x: 3, y });
    const route = find(map, mover(1, 0), { x: 4, y: 0 });
    expect(route?.cost).toBe(5 * 9);
    expect(route?.path.at(-1)).toEqual({ x: 4, y: 0 });
  });

  it('prefers a longer way over difficult terrain when it is cheaper', () => {
    let map = openMap(5, 3);
    for (const y of [0, 1, 2]) map = withTerrain(map, { x: 2, y }, 'difficult');
    expect(find(map, mover(0, 1), { x: 4, y: 1 })?.cost).toBe(25);
    const wide = withTerrain(openMap(5, 3), { x: 2, y: 1 }, 'water');
    const route = find(wide, mover(0, 1), { x: 4, y: 1 });
    expect(route?.cost).toBe(20);
    expect(route?.path).not.toContainEqual({ x: 2, y: 1 });
  });

  it('keeps to the shortest way when the terrain on it costs less than going round', () => {
    const map = withTerrain(openMap(5, 5), { x: 2, y: 2 }, 'difficult');
    expect(find(map, mover(0, 2), { x: 4, y: 2 })?.cost).toBe(20);
  });

  it('is null when walls close the goal in', () => {
    let map = openMap(6, 6);
    for (const to of [
      { x: 4, y: 3 },
      { x: 4, y: 5 },
      { x: 3, y: 4 },
      { x: 5, y: 4 },
    ]) {
      map = withWall(map, { x: 4, y: 4 }, to);
    }
    expect(find(map, mover(0, 0), { x: 4, y: 4 })).toBeNull();
  });

  it('is null for a goal outside the map, on impassable ground or occupied', () => {
    expect(find(openMap(6, 6), mover(0, 0), { x: 6, y: 0 })).toBeNull();
    expect(
      find(withTerrain(openMap(6, 6), { x: 3, y: 0 }, 'impassable'), mover(0, 0), { x: 3, y: 0 }),
    ).toBeNull();
    const map = openMap(6, 6, [pawn('friend', 3, 0)]);
    expect(
      find(
        map,
        mover(0, 0),
        { x: 3, y: 0 },
        context({ occupants: new Map([['friend', 'party']]) }),
      ),
    ).toBeNull();
  });

  it('goes through an ally and around an enemy', () => {
    let map = openMap(5, 3, [pawn('friend', 2, 1)]);
    for (const y of [0, 2]) map = withWall(map, { x: 1, y }, { x: 2, y });
    const party = context({ occupants: new Map<string, Allegiance>([['friend', 'party']]) });
    expect(find(map, mover(0, 1), { x: 4, y: 1 }, party)?.cost).toBe(20);
    expect(find(map, mover(0, 1), { x: 4, y: 1 })).toBeNull();
  });

  it('ignores the movement left, so a route can be longer than the speed', () => {
    expect(
      find(openMap(8, 8), mover(0, 0), { x: 7, y: 7 }, context({ remainingFeet: 5 }))?.cost,
    ).toBe(35);
  });

  it('prefers the way over the difficult square when the way round costs just as much', () => {
    const map = withTerrain(openMap(5, 5), { x: 2, y: 2 }, 'difficult');
    const route = find(map, mover(0, 1), { x: 2, y: 2 });
    expect(flat(route?.path ?? [])).toBe('1,1 2,2');
    expect(route?.cost).toBe(15);
  });

  it('breaks a tie between equal routes towards the goal', () => {
    const map = withTerrain(openMap(5, 5), { x: 2, y: 2 }, 'difficult');
    const route = find(map, mover(0, 4), { x: 3, y: 1 });
    expect(flat(route?.path ?? [])).toBe('1,3 2,2 3,1');
    expect(route?.cost).toBe(20);
  });

  it('keeps the first of two equal routes it found, and heads straight for the goal among equals', () => {
    const map = withTerrain(openMap(5, 5), { x: 0, y: 0 }, 'difficult');
    expect(flat(find(map, mover(0, 2), { x: 0, y: 0 })?.path ?? [])).toBe('0,1 0,0');
    expect(flat(find(map, mover(0, 4), { x: 0, y: 0 })?.path ?? [])).toBe('0,3 0,2 0,1 0,0');
    expect(flat(find(map, mover(0, 0), { x: 0, y: 3 })?.path ?? [])).toBe('0,1 0,2 0,3');
    expect(flat(find(map, mover(0, 0), { x: 1, y: 3 })?.path ?? [])).toBe('0,1 0,2 1,3');
  });

  it('is null at once for a start that is not on the map', () => {
    expect(find(openMap(3, 3), mover(2, 2, 2), { x: 0, y: 0 })).toBeNull();
    expect(find(openMap(3, 3), mover(0.5, 0), { x: 0, y: 0 })).toBeNull();
  });

  it('is null for a large goal footprint that leaves the map or sits on a pillar', () => {
    expect(find(openMap(6, 6), mover(0, 0, 2), { x: 5, y: 5 })).toBeNull();
    const map = withTerrain(openMap(6, 6), { x: 4, y: 4 }, 'impassable');
    expect(find(map, mover(0, 0, 2), { x: 3, y: 3 })).toBeNull();
    expect(find(map, mover(0, 0, 2), { x: 2, y: 2 })).not.toBeNull();
  });

  it('goes around a pillar rather than cut its corner', () => {
    const map = withTerrain(openMap(3, 3), { x: 1, y: 0 }, 'impassable');
    expect(flat(find(map, mover(0, 0), { x: 2, y: 1 })?.path ?? [])).toBe('0,1 1,1 2,1');
  });

  it('crosses the room of a hostile ogre at difficult-terrain cost, as validateMove does', () => {
    const ogre = pawn('ogre', 1, 0, 3, 'huge');
    const ctx = context({ occupants: new Map([['ogre', 'foe']]) });
    const route = find(openMap(5, 3, [ogre]), mover(0, 1), { x: 4, y: 1 }, ctx);
    expect(route?.cost).toBe(35);
  });

  it('fits a large token through a gap that it can use and not through one that it cannot', () => {
    let map = openMap(8, 5);
    for (let y = 0; y < 5; y++) if (y !== 2) map = withWall(map, { x: 3, y }, { x: 4, y });
    expect(find(map, mover(0, 1), { x: 6, y: 1 })?.cost).toBe(30);
    expect(find(map, mover(0, 1, 2), { x: 6, y: 1 })).toBeNull();
  });
});

describe('findPath on a big map', () => {
  const SIZE = 60;
  const serpentine = (): GridMap => {
    let map = openMap(SIZE, SIZE);
    for (let row = 1; row < SIZE; row += 2) {
      const gap = (row >> 1) % 2 === 0 ? SIZE - 1 : 0;
      for (let x = 0; x < SIZE; x++) {
        if (x !== gap) map = withWall(map, { x, y: row - 1 }, { x, y: row });
      }
    }
    return map;
  };
  // Under mutation the code is instrumented and slow; the routes are still checked.
  const budget = (milliseconds: number) =>
    process.env.MUTATION_RUN ? Number.POSITIVE_INFINITY : milliseconds;
  /** The best of five runs after one warm-up, so a busy machine does not fail a sound search. */
  const timed = <T>(run: () => T): [T, number] => {
    const result = run();
    let best = Number.POSITIVE_INFINITY;
    for (let attempt = 0; attempt < 5; attempt++) {
      const start = performance.now();
      run();
      best = Math.min(best, performance.now() - start);
    }
    return [result, best];
  };

  it('finds its way along a serpentine maze in well under 200 ms', () => {
    const [route, milliseconds] = timed(() =>
      find(serpentine(), mover(0, 0), { x: 0, y: SIZE - 1 }),
    );
    expect(route?.path.at(-1)).toEqual({ x: 0, y: SIZE - 1 });
    expect(milliseconds).toBeLessThan(budget(200));
  });

  it('gives up on a goal that cannot be reached, after searching everything, in under 200 ms', () => {
    let map = openMap(SIZE, SIZE);
    for (const to of [
      { x: 58, y: 59 },
      { x: 59, y: 58 },
    ])
      map = withWall(map, { x: 59, y: 59 }, to);
    const [route, milliseconds] = timed(() => find(map, mover(0, 0), { x: 59, y: 59 }));
    expect(route).toBeNull();
    expect(milliseconds).toBeLessThan(budget(200));
  });

  it('refuses a goal that is occupied, impassable or off the map without searching', () => {
    const ally = pawn('ally', 30, 30);
    const map = withTerrain(openMap(SIZE, SIZE, [ally]), { x: 10, y: 10 }, 'impassable');
    const ctx = context({ occupants: new Map([['ally', 'party']]) });
    for (const goal of [
      { x: 30, y: 30 },
      { x: 10, y: 10 },
      { x: 60, y: 0 },
      { x: -1, y: 0 },
    ]) {
      const cheapestStepFeet = vi.fn(srdMovement.cheapestStepFeet);
      const policy = { ...srdMovement, cheapestStepFeet };
      expect(findPath(map, mover(0, 0), goal, policy, ctx)).toBeNull();
      expect(cheapestStepFeet).not.toHaveBeenCalled();
    }
  });
});

describe('findPath against an independent search', () => {
  const BIG = 1_000_000;
  const EDGES: readonly Edge[] = [
    { kind: 'wall' },
    { kind: 'window' },
    { kind: 'door', state: 'closed' },
    { kind: 'door', state: 'locked' },
    { kind: 'secretDoor', state: 'open' },
    { kind: 'door', state: 'open' },
  ];
  const TERRAINS: readonly Terrain[] = ['difficult', 'water', 'impassable'];
  const CATEGORIES_OF_SIZE: readonly (readonly SizeCategory[])[] = [
    [],
    ['tiny', 'small', 'medium'],
    ['large'],
    ['huge'],
  ];

  function smallWorld(
    seed: number,
    size: number,
  ): { map: GridMap; token: MapToken; ctx: MoveContext } {
    const rng: Rng = seededRng(seed);
    const width = rng.nextInt(5, 7);
    const height = rng.nextInt(5, 7);
    const edges = emptyEdges(width, height);
    const pick = (edge: Edge): Edge =>
      rng.nextInt(0, 6) === 0 ? (EDGES[rng.nextInt(0, 5)] as Edge) : edge;
    const horizontal = edges.horizontal.map(pick);
    const vertical = edges.vertical.map(pick);
    const terrain = Array.from(
      { length: width * height },
      (): Terrain =>
        rng.nextInt(0, 5) === 0 ? (TERRAINS[rng.nextInt(0, 2)] as Terrain) : 'normal',
    );
    const token = mover(rng.nextInt(0, width - size), rng.nextInt(0, height - size), size);
    const taken = new Set<number>();
    const footprint = (t: MapToken) =>
      Array.from(
        { length: t.size * t.size },
        (_, n) => (t.y + Math.floor(n / t.size)) * width + t.x + (n % t.size),
      );
    for (const cell of footprint(token)) taken.add(cell);
    const others: MapToken[] = [];
    const occupants = new Map<string, Allegiance>();
    for (let n = 0; n < rng.nextInt(0, 5); n++) {
      const otherSize = rng.nextInt(1, 3);
      const categories = CATEGORIES_OF_SIZE[otherSize] as readonly SizeCategory[];
      const category = categories[rng.nextInt(0, categories.length - 1)] as SizeCategory;
      const other = pawn(
        `other-${n}`,
        rng.nextInt(0, width - otherSize),
        rng.nextInt(0, height - otherSize),
        otherSize,
        category,
      );
      if (footprint(other).some((cell) => taken.has(cell))) continue;
      for (const cell of footprint(other)) taken.add(cell);
      others.push(other);
      occupants.set(other.id, rng.nextInt(0, 1) === 0 ? 'party' : 'foe');
    }
    const map: GridMap = {
      ...openMap(width, height, [token, ...others]),
      edges: { horizontal, vertical },
      terrain,
    };
    return { map, token, ctx: context({ remainingFeet: BIG, occupants }) };
  }

  /**
   * The cheapest cost for a size 1 token to stop on the goal, with the rules of the SRD written out
   * again from the raw edges, terrain and tokens of the map: it never calls the code under test.
   */
  function independentCost(
    map: GridMap,
    token: MapToken,
    goal: Cell,
    ctx: MoveContext,
  ): number | null {
    const { width, height } = map;
    const wall = (edge: Edge | undefined): boolean =>
      edge !== undefined &&
      (edge.kind === 'wall' ||
        edge.kind === 'window' ||
        edge.kind === 'secretDoor' ||
        (edge.kind === 'door' && edge.state !== 'open'));
    const sideBlocked = (ax: number, ay: number, bx: number, by: number): boolean =>
      ay === by
        ? wall(map.edges.vertical[ay * (width + 1) + Math.max(ax, bx)])
        : wall(map.edges.horizontal[Math.max(ay, by) * width + ax]);
    const rank = (category: SizeCategory) =>
      ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'].indexOf(category);
    const dist = Array.from({ length: width * height }, () => Number.POSITIVE_INFINITY);
    dist[token.y * width + token.x] = 0;
    const done = new Set<number>();
    for (;;) {
      let best = -1;
      for (let index = 0; index < dist.length; index++) {
        if (
          !done.has(index) &&
          dist[index] !== Number.POSITIVE_INFINITY &&
          (best < 0 || (dist[index] as number) < (dist[best] as number))
        )
          best = index;
      }
      if (best < 0) break;
      done.add(best);
      const x = best % width;
      const y = Math.floor(best / width);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if ((dx === 0 && dy === 0) || nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const terrain = map.terrain[ny * width + nx];
          if (terrain === 'impassable') continue;
          if (dx === 0 || dy === 0) {
            if (sideBlocked(x, y, nx, ny)) continue;
          } else {
            const pillar = (cx: number, cy: number) =>
              map.terrain[cy * width + cx] === 'impassable';
            if (
              sideBlocked(x, y, nx, y) ||
              sideBlocked(nx, y, nx, ny) ||
              sideBlocked(x, y, x, ny) ||
              sideBlocked(x, ny, nx, ny) ||
              pillar(nx, y) ||
              pillar(x, ny)
            )
              continue;
          }
          const other = map.tokens.find(
            (t) =>
              t.id !== token.id && nx >= t.x && nx < t.x + t.size && ny >= t.y && ny < t.y + t.size,
          );
          let slow = terrain === 'difficult' || terrain === 'water';
          if (other !== undefined) {
            if (nx === goal.x && ny === goal.y) continue;
            const hostile = ctx.occupants.get(other.id) !== ctx.allegiance;
            if (hostile && other.category !== 'tiny') {
              if (Math.abs(rank(token.category) - rank(other.category)) < 2) continue;
              slow = true;
            }
          }
          const total = (dist[best] as number) + (slow ? 10 : 5);
          if (total < (dist[ny * width + nx] as number)) dist[ny * width + nx] = total;
        }
      }
    }
    const result = dist[goal.y * width + goal.x] as number;
    return result === Number.POSITIVE_INFINITY ? null : result;
  }

  it('finds the same cheapest cost as a search written from the raw map, for size 1 tokens', () => {
    let found = 0;
    let missing = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const { map, token, ctx } = smallWorld(seed, 1);
      const rng = seededRng(seed * 31);
      for (let attempt = 0; attempt < 4; attempt++) {
        const goal = { x: rng.nextInt(0, map.width - 1), y: rng.nextInt(0, map.height - 1) };
        const route = findPath(map, token, goal, srdMovement, ctx);
        const expected =
          goal.x === token.x && goal.y === token.y ? 0 : independentCost(map, token, goal, ctx);
        expect(route?.cost ?? null, `seed ${seed} goal ${goal.x},${goal.y}`).toBe(expected);
        if (route === null) missing++;
        else found++;
      }
    }
    expect(found).toBeGreaterThan(200);
    expect(missing).toBeGreaterThan(30);
  });

  it('returns only routes that validateMove accepts at exactly their cost, for tokens of any size', () => {
    let found = 0;
    let missing = 0;
    for (let seed = 1; seed <= 120; seed++) {
      for (const size of [1, 2, 3]) {
        const { map, token, ctx } = smallWorld(seed * 7 + size, size);
        const rng = seededRng(seed * 13 + size);
        const goal = { x: rng.nextInt(0, map.width - size), y: rng.nextInt(0, map.height - size) };
        const route = findPath(map, token, goal, srdMovement, ctx);
        if (route === null) {
          missing++;
          continue;
        }
        found++;
        expect(validateMove(map, token, route.path, srdMovement, ctx)).toEqual({
          ok: true,
          cost: route.cost,
          end: route.path.at(-1) ?? { x: token.x, y: token.y },
        });
        expect(findPath(map, token, goal, srdMovement, ctx)).toEqual(route);
      }
    }
    expect(found).toBeGreaterThan(100);
    expect(missing).toBeGreaterThan(10);
  });
});

describe('Frontier', () => {
  const entry = (f: number, h: number, index: number): Entry => ({ f, h, g: f - h, index });

  it('is empty to begin with', () => {
    expect(new Frontier().size).toBe(0);
  });

  it('hands out the entries by lowest f, then lowest h, whatever the order they came in', () => {
    const frontier = new Frontier();
    const entries = [
      entry(7, 2, 0),
      entry(3, 3, 1),
      entry(9, 1, 2),
      entry(3, 1, 3),
      entry(5, 5, 4),
      entry(1, 1, 5),
      entry(3, 2, 6),
    ];
    for (const item of entries) frontier.push(item);
    expect(frontier.size).toBe(7);
    const order: number[] = [];
    while (frontier.size > 0) order.push(frontier.pop().index);
    expect(order).toEqual([5, 3, 6, 1, 4, 0, 2]);
    expect(frontier.size).toBe(0);
  });
});
