import { describe, expect, test } from 'vitest';
import type { AmbientScript } from '../../../src/domain/ambient/AmbientScript';
import {
  FLEE_DISTANCE,
  MAX_WALKERS,
  planWalks,
  STOP_DISTANCE,
  type WalkInput,
  type WalkMemory,
} from '../../../src/domain/ambient/planWalks';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import type { Cell } from '../../../src/domain/board/edges';
import { findPath } from '../../../src/domain/board/findPath';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { seededRng } from '../../../src/domain/shared/seededRng';
import { seedOf } from '../../../src/domain/shared/seedOf';
import { boardToken } from '../../server/board/boardFixtures';
import { openMap, withEdge, withTerrain } from '../board/moveFixtures';

const script = (over: Partial<AmbientScript> = {}): AmbientScript => ({
  id: 's',
  name: 'Vecina',
  description: 'Una vecina.',
  category: 'ciudad',
  size: 'medium',
  behaviour: { kind: 'wander', radius: 3 },
  lines: ['a', 'b', 'c'],
  reaction: 'ignore',
  ...over,
});

const person = (id: string, x: number, y: number, over: Partial<BoardToken> = {}): BoardToken =>
  boardToken({
    id,
    side: 'ambient',
    ownerId: null,
    x,
    y,
    label: id,
    ambientScript: 's',
    visibleToParty: true,
    ...over,
  });

const party = (x: number, y: number, over: Partial<BoardToken> = {}): BoardToken =>
  boardToken({ id: `party-${x}-${y}`, x, y, ...over });

const plan = (tokens: readonly BoardToken[], over: Partial<WalkInput> = {}) =>
  planWalks({
    map: openMap(20, 20),
    tokens,
    scripts: [script()],
    memories: [],
    version: 1,
    policy: srdMovement,
    ...over,
  });

/** The dice of a token in a round, as the plan draws them. */
const diceOf = (id: string, version: number) => seededRng(seedOf(`${id}:${version}`));

const rests = (id: string, version: number): boolean => diceOf(id, version).nextInt(0, 1) === 0;

/** The first goal a wanderer draws around `home` in a round where it does not rest. */
function firstGoal(id: string, version: number, home: Cell, radius: number): Cell {
  const dice = diceOf(id, version);
  dice.nextInt(0, 1);
  return { x: home.x + dice.nextInt(-radius, radius), y: home.y + dice.nextInt(-radius, radius) };
}

/** The first version from 1 where `wanted` holds. */
function versionWhere(wanted: (version: number) => boolean): number {
  for (let version = 1; version < 5000; version++) if (wanted(version)) return version;
  throw new Error('no such version');
}

const walking = (id: string) => versionWhere((version) => !rests(id, version));

const cellsAlong = (map: GridMap, from: Cell, to: Cell, size = 1): Cell[] =>
  (
    findPath({ ...map, tokens: [] }, { ...boardMapToken(from, size) }, to, srdMovement, {
      remainingFeet: 1000,
      allegiance: 'party',
      occupants: new Map(),
    }) as { path: Cell[] }
  ).path;

const boardMapToken = (at: Cell, size: number) => ({
  id: 'x',
  x: at.x,
  y: at.y,
  size,
  category: 'medium' as const,
  label: 'x',
  kind: 'npc' as const,
  side: 'ambient' as const,
  hidden: false,
  monsterId: null,
  ownerId: null,
});

describe('who walks', () => {
  test('plans nothing when nobody of the townsfolk is there', () => {
    expect(plan([party(1, 1)])).toStrictEqual({ moves: [], places: [] });
  });

  test('leaves alone the hidden, the scenery, the unknown scripts and tokens of other sides', () => {
    const version = walking('a');
    const tokens = [
      person('a', 5, 5, { hidden: true }),
      person('b', 7, 5, { ambientScript: null }),
      person('c', 9, 5, { ambientScript: 'unknown' }),
      person('d', 11, 5, { side: 'neutral' }),
    ];
    expect(plan(tokens, { version })).toStrictEqual({ moves: [], places: [] });
  });

  test('plans at most forty of them, from the one the version points at, by id', () => {
    const tokens = Array.from({ length: 45 }, (_, index) =>
      person(
        `t${String(index).padStart(2, '0')}`,
        1 + (index % 15) * 1,
        1 + Math.floor(index / 15) * 3,
      ),
    );
    const planned = (version: number) =>
      plan(tokens, { version, map: openMap(30, 30) })
        .places.map(({ tokenId }) => tokenId)
        .sort();
    const ids = tokens.map(({ id }) => id);
    expect(MAX_WALKERS).toBe(40);
    expect(planned(7)).toStrictEqual(
      ids.filter((id) => !['t02', 't03', 't04', 't05', 't06'].includes(id)),
    );
    expect(planned(45)).toStrictEqual(ids.slice(0, 40));
    expect(planned(0)).toStrictEqual(ids.slice(0, 40));
    expect(planned(44)).toStrictEqual([...ids.slice(44), ...ids.slice(0, 39)].sort());
  });
});

describe('wandering', () => {
  const start = { x: 8, y: 8 };

  test('rests in the rounds the dice say, and remembers where it was put', () => {
    const version = versionWhere((v) => rests('a', v));
    expect(plan([person('a', start.x, start.y)], { version })).toStrictEqual({
      moves: [],
      places: [{ tokenId: 'a', home: start, last: start, leg: 0 }],
    });
  });

  test('walks half its speed toward a cell around its place, the rest of the rounds', () => {
    const version = walking('a');
    const goal = firstGoal('a', version, start, 3);
    const path = cellsAlong(openMap(20, 20), start, goal);
    const end = path[Math.min(path.length, 3) - 1] as Cell;
    expect(path.length).toBeGreaterThan(0);
    const result = plan([person('a', start.x, start.y)], { version });
    expect(result).toStrictEqual({
      moves: [{ tokenId: 'a', to: end }],
      places: [{ tokenId: 'a', home: start, last: end, leg: 0 }],
    });
  });

  test('tries four goals and then gives up', () => {
    const draws = (version: number) => {
      const dice = diceOf('a', version);
      dice.nextInt(0, 1);
      return Array.from({ length: 5 }, () => ({
        x: 8 + dice.nextInt(-1, 1),
        y: 8 + dice.nextInt(-1, 1),
      }));
    };
    const stays = (goals: Cell[]) => goals.every(({ x, y }) => x === 8 && y === 8);
    const four = versionWhere(
      (v) => !rests('a', v) && stays(draws(v).slice(0, 4)) && !stays(draws(v)),
    );
    const fifth = draws(four)[4] as Cell;
    expect(
      plan([person('a', 8, 8)], {
        version: four,
        scripts: [script({ behaviour: { kind: 'wander', radius: 1 } })],
      }).moves,
    ).toStrictEqual([]);
    expect(fifth).not.toStrictEqual({ x: 8, y: 8 });
    const three = versionWhere(
      (v) => !rests('a', v) && stays(draws(v).slice(0, 3)) && !stays(draws(v).slice(0, 4)),
    );
    const fourth = draws(three)[3] as Cell;
    expect(
      plan([person('a', 8, 8)], {
        version: three,
        scripts: [script({ behaviour: { kind: 'wander', radius: 1 } })],
      }).moves,
    ).toStrictEqual([{ tokenId: 'a', to: fourth }]);
  });

  test('an idle one stays and remembers nothing even when a route was left in its memory', () => {
    const memory: WalkMemory = {
      tokenId: 'a',
      home: { x: 0, y: 0 },
      last: { x: 3, y: 3 },
      route: [
        { x: 2, y: 2 },
        { x: 12, y: 12 },
      ],
      leg: 1,
    };
    const result = plan([person('a', 8, 8)], {
      version: walking('a'),
      scripts: [script({ behaviour: { kind: 'idle' } })],
      memories: [memory],
    });
    expect(result).toStrictEqual({ moves: [], places: [] });
  });
});

describe('the place of a wanderer', () => {
  const memory = (home: Cell, last: Cell): WalkMemory => ({
    tokenId: 'a',
    home,
    last,
    route: null,
    leg: 0,
  });

  test('it wanders around the place it was put, wherever it stands now', () => {
    const home = { x: 14, y: 14 };
    const version = walking('a');
    const goal = firstGoal('a', version, home, 3);
    const from = { x: 8, y: 8 };
    const path = cellsAlong(openMap(20, 20), from, goal);
    const end = path[2] as Cell;
    const result = plan([person('a', from.x, from.y)], { version, memories: [memory(home, from)] });
    expect(result.moves).toStrictEqual([{ tokenId: 'a', to: end }]);
    expect(result.places).toStrictEqual([{ tokenId: 'a', home, last: end, leg: 0 }]);
  });

  test('somebody else moving it makes where it stands its place', () => {
    const version = walking('a');
    const home = { x: 14, y: 14 };
    const stood = { x: 3, y: 3 };
    const goal = firstGoal('a', version, { x: 8, y: 8 }, 3);
    const path = cellsAlong(openMap(20, 20), { x: 8, y: 8 }, goal);
    const result = plan([person('a', 8, 8)], { version, memories: [memory(home, stood)] });
    expect(result.moves).toStrictEqual([{ tokenId: 'a', to: path[2] }]);
    expect(result.places).toStrictEqual([
      { tokenId: 'a', home: { x: 8, y: 8 }, last: path[2], leg: 0 },
    ]);
  });
});

describe('what the walk may not do', () => {
  test('a closed door keeps it in, and an open one does not', () => {
    let sealed = openMap(20, 20);
    const room = { x: 8, y: 8 };
    sealed = withEdge(sealed, { x: 8, y: 7 }, room, { kind: 'wall' });
    sealed = withEdge(sealed, { x: 8, y: 9 }, room, { kind: 'wall' });
    sealed = withEdge(sealed, { x: 7, y: 8 }, room, { kind: 'wall' });
    const closed = withEdge(sealed, { x: 9, y: 8 }, room, { kind: 'door', state: 'closed' });
    const open = withEdge(sealed, { x: 9, y: 8 }, room, { kind: 'door', state: 'open' });
    const walked = (map: GridMap) =>
      Array.from(
        { length: 40 },
        (_, index) => plan([person('a', room.x, room.y)], { map, version: index + 1 }).moves,
      ).flat();
    expect(walked(closed)).toStrictEqual([]);
    expect(walked(open).length).toBeGreaterThan(0);
  });

  test('never ends on another token, backing off to the last free cell', () => {
    const home = { x: 14, y: 8 };
    const here = { x: 8, y: 8 };
    const version = versionWhere((v) => {
      if (rests('a', v)) return false;
      const goal = firstGoal('a', v, home, 1);
      return goal.x === 14 && goal.y === 8;
    });
    const memories: WalkMemory[] = [{ tokenId: 'a', home, last: here, route: null, leg: 0 }];
    const scripts = [script({ behaviour: { kind: 'wander', radius: 1 } })];
    const free = plan([person('a', here.x, here.y)], { version, memories, scripts });
    expect(free.moves).toStrictEqual([{ tokenId: 'a', to: { x: 11, y: 8 } }]);
    const blocked = plan([person('a', here.x, here.y), party(11, 8)], {
      version,
      memories,
      scripts,
    });
    expect(blocked.moves).toStrictEqual([{ tokenId: 'a', to: { x: 10, y: 8 } }]);
    const twice = plan([person('a', here.x, here.y), party(11, 8), party(10, 8)], {
      version,
      memories,
      scripts,
    });
    expect(twice.moves).toStrictEqual([{ tokenId: 'a', to: { x: 9, y: 8 } }]);
  });
});

describe('two that want the same cell', () => {
  const scared = script({ behaviour: { kind: 'idle' }, reaction: 'flee' });
  const tokens = [person('a', 10, 10), person('b', 10, 11), party(8, 10)];

  test('the one planned first takes it and the other goes elsewhere', () => {
    const first = plan(tokens, { scripts: [scared], version: 2 });
    expect(first.moves[0]).toStrictEqual({ tokenId: 'a', to: { x: 16, y: 4 } });
    expect(first.moves[1]).toStrictEqual({ tokenId: 'b', to: { x: 16, y: 5 } });
    expect(first.moves).toHaveLength(2);
  });

  test('they are planned by id, whatever the order the board lists them in', () => {
    const listed = [party(8, 10), tokens[1] as BoardToken, tokens[0] as BoardToken];
    expect(plan(listed, { scripts: [scared], version: 2 })).toStrictEqual(
      plan(tokens, { scripts: [scared], version: 2 }),
    );
  });
});

describe('two wanderers that head for the same cell', () => {
  test('the second one stops short of the one that got there first', () => {
    const home = { x: 14, y: 8 };
    const scripts = [script({ behaviour: { kind: 'wander', radius: 1 } })];
    const tokens = [person('a', 8, 8), person('b', 7, 8, { speedFeet: 40 })];
    const memories: WalkMemory[] = [
      { tokenId: 'a', home, last: { x: 8, y: 8 }, route: null, leg: 0 },
      { tokenId: 'b', home, last: { x: 7, y: 8 }, route: null, leg: 0 },
    ];
    const endOf = (id: string, version: number) =>
      plan(
        tokens.filter((token) => token.id === id),
        { version, scripts, memories },
      ).moves[0]?.to;
    const version = versionWhere((v) => {
      const a = endOf('a', v);
      const b = endOf('b', v);
      return a !== undefined && b !== undefined && a.x === b.x && a.y === b.y;
    });
    const { moves } = plan(tokens, { version, scripts, memories });
    const solo = endOf('a', version) as Cell;
    expect(moves).toHaveLength(2);
    expect(moves.map(({ to }) => `${to.x},${to.y}`)).toContain(`${solo.x},${solo.y}`);
    expect(new Set(moves.map(({ to }) => `${to.x},${to.y}`)).size).toBe(2);
  });
});

describe('reactions', () => {
  const reacting = (reaction: AmbientScript['reaction'], behaviour: AmbientScript['behaviour']) =>
    script({ reaction, behaviour });

  test.each(['call_guards'] as const)(
    '%s: stops with someone of the party within two cells, and walks with someone at three',
    (reaction) => {
      const version = walking('a');
      const scripts = [reacting(reaction, { kind: 'wander', radius: 3 })];
      expect(STOP_DISTANCE).toBe(2);
      const stopped = plan([person('a', 8, 8), party(10, 8)], { version, scripts });
      expect(stopped.moves).toStrictEqual([]);
      expect(stopped.places).toStrictEqual([
        { tokenId: 'a', home: { x: 8, y: 8 }, last: { x: 8, y: 8 }, leg: 0 },
      ]);
      const near = plan([person('a', 8, 8), party(8, 6)], { version, scripts });
      expect(near.moves).toStrictEqual([]);
      const away = plan([person('a', 8, 8), party(11, 8)], { version, scripts });
      expect(away.moves).toHaveLength(1);
    },
  );

  test('it only reacts to the party it can see: out of sight it goes on its way', () => {
    const version = walking('a');
    const scripts = [reacting('watch', { kind: 'wander', radius: 3 })];
    const result = plan([person('a', 8, 8, { visibleToParty: false }), party(9, 8)], {
      version,
      scripts,
    });
    expect(result.moves).toHaveLength(1);
  });

  test('a copy of a party token is no one to react to', () => {
    const version = walking('a');
    const scripts = [reacting('watch', { kind: 'wander', radius: 3 })];
    const copy = party(9, 8, { copyOf: 'other' });
    expect(plan([person('a', 8, 8), copy], { version, scripts }).moves).toHaveLength(1);
  });

  describe('flee', () => {
    const scared = script({ behaviour: { kind: 'idle' }, reaction: 'flee' });

    test('runs with someone within four cells, at its whole speed, to where the party is farther', () => {
      expect(FLEE_DISTANCE).toBe(4);
      const result = plan([person('a', 10, 10), party(6, 10)], { scripts: [scared] });
      expect(result.moves).toStrictEqual([{ tokenId: 'a', to: { x: 16, y: 4 } }]);
      expect(result.places).toStrictEqual([]);
    });

    test('runs up and down as well as sideways, up to the last cell it can reach', () => {
      const result = plan([person('a', 10, 10), party(10, 8)], { scripts: [scared] });
      expect(result.moves).toStrictEqual([{ tokenId: 'a', to: { x: 4, y: 16 } }]);
    });

    test('does not run from what it does not see', () => {
      expect(
        plan([person('a', 10, 10, { visibleToParty: false }), party(9, 10)], { scripts: [scared] })
          .moves,
      ).toStrictEqual([]);
    });

    test('with nobody of the party there is nobody to run from', () => {
      expect(plan([person('a', 10, 10)], { scripts: [scared] }).moves).toStrictEqual([]);
    });

    test('tries another goal when the best one cannot be reached, but only six', () => {
      const blocked = (count: number) => {
        let map = openMap(20, 20);
        for (let y = 4; y < 4 + count; y++) map = withTerrain(map, { x: 16, y }, 'impassable');
        return plan([person('a', 10, 10), party(8, 10)], { scripts: [scared], map }).moves;
      };
      expect(blocked(1)).toStrictEqual([{ tokenId: 'a', to: { x: 16, y: 5 } }]);
      expect(blocked(5)).toStrictEqual([{ tokenId: 'a', to: { x: 16, y: 9 } }]);
      expect(blocked(6)).toStrictEqual([]);
    });

    test('a big one runs to the farthest place where all of it fits', () => {
      const big = { size: 2, category: 'large' as const };
      const result = plan([person('a', 17, 17, big), party(14, 17)], { scripts: [scared] });
      expect(result.moves).toStrictEqual([{ tokenId: 'a', to: { x: 11, y: 11 } }]);
      const corner = plan([person('a', 17, 17, big), party(13, 13)], { scripts: [scared] });
      expect(corner.moves).toStrictEqual([{ tokenId: 'a', to: { x: 18, y: 11 } }]);
    });
  });
});

describe('a patrol with no route', () => {
  test('stays still', () => {
    const version = walking('a');
    const patrol = script({ behaviour: { kind: 'patrol' }, reaction: 'watch' });
    expect(plan([person('a', 8, 8)], { version, scripts: [patrol] })).toStrictEqual({
      moves: [],
      places: [],
    });
  });
});

describe('a patrol with a route', () => {
  const guard = script({ behaviour: { kind: 'patrol' }, reaction: 'ignore' });
  const there = { x: 5, y: 5 };
  const far = { x: 14, y: 5 };

  /** Where a patrol stands after each of `rounds` rounds, and the step it walks to, feeding every round the last one's answer. */
  function follow(
    route: readonly Cell[],
    start: Cell,
    rounds: number,
    over: Partial<WalkInput> & { others?: BoardToken[]; leg?: number } = {},
  ) {
    const { others = [], leg: first = 0, ...rest } = over;
    let at = start;
    let leg = first;
    const stood: Cell[] = [];
    const legs: number[] = [];
    for (let round = 1; round <= rounds; round++) {
      const result = plan([person('a', at.x, at.y), ...others], {
        scripts: [guard],
        memories: [{ tokenId: 'a', home: start, last: at, route, leg }],
        version: round,
        ...rest,
      });
      at = result.moves[0]?.to ?? at;
      leg = result.places[0]?.leg ?? leg;
      stood.push(at);
      legs.push(leg);
    }
    return { stood, legs };
  }

  test('walks to its next point at half its speed, and tells the step it is at', () => {
    const result = plan([person('a', 5, 5)], {
      scripts: [guard],
      memories: [{ tokenId: 'a', home: there, last: there, route: [there, far], leg: 0 }],
    });
    expect(result.moves).toStrictEqual([{ tokenId: 'a', to: { x: 8, y: 5 } }]);
    expect(result.places).toStrictEqual([
      { tokenId: 'a', home: there, last: { x: 8, y: 5 }, leg: 1 },
    ]);
  });

  test('walks over a foe that has fallen in a narrow way, and not past one on its feet', () => {
    const inTheWay = (hpCurrent: number) => {
      const foe = boardToken({
        id: 'orc',
        side: 'foe',
        ownerId: null,
        x: 2,
        y: 0,
        hpCurrent,
        hpMax: 9,
      });
      return plan([person('a', 1, 0), foe], {
        map: openMap(8, 1),
        scripts: [guard],
        memories: [
          {
            tokenId: 'a',
            home: { x: 1, y: 0 },
            last: { x: 1, y: 0 },
            route: [{ x: 4, y: 0 }],
            leg: 0,
          },
        ],
      }).moves;
    };
    expect(inTheWay(0)).toStrictEqual([{ tokenId: 'a', to: { x: 4, y: 0 } }]);
    expect(inTheWay(9)).toStrictEqual([]);
  });

  test('goes round a route whose last point touches the first, and never back', () => {
    const ring = [there, { x: 11, y: 5 }, { x: 11, y: 9 }, { x: 5, y: 9 }, { x: 5, y: 6 }];
    const { stood, legs } = follow(ring, there, 9);
    expect(stood).toStrictEqual([
      { x: 8, y: 5 },
      { x: 11, y: 5 },
      { x: 11, y: 8 },
      { x: 11, y: 9 },
      { x: 8, y: 9 },
      { x: 5, y: 9 },
      { x: 5, y: 6 },
      there,
      { x: 8, y: 5 },
    ]);
    expect(legs).toStrictEqual([1, 2, 2, 3, 3, 4, 0, 1, 1]);
  });

  test('a route of one point is a place to walk to and stand on', () => {
    const { stood, legs } = follow([{ x: 11, y: 5 }], there, 4);
    expect(stood).toStrictEqual([
      { x: 8, y: 5 },
      { x: 11, y: 5 },
      { x: 11, y: 5 },
      { x: 11, y: 5 },
    ]);
    expect(legs).toStrictEqual([0, 0, 0, 0]);
    const standing = plan([person('a', 11, 5)], {
      scripts: [guard],
      memories: [
        { tokenId: 'a', home: there, last: { x: 11, y: 5 }, route: [{ x: 11, y: 5 }], leg: 0 },
      ],
    });
    expect(standing).toStrictEqual({ moves: [], places: [] });
  });

  test('waits when none of its points can be reached, without looking for ever', () => {
    const route = [there, { x: 11, y: 5 }];
    const map = withTerrain(openMap(20, 20), { x: 11, y: 5 }, 'impassable');
    expect(
      plan([person('a', 5, 5)], {
        map,
        scripts: [guard],
        memories: [{ tokenId: 'a', home: there, last: there, route, leg: 0 }],
      }),
    ).toStrictEqual({ moves: [], places: [] });
  });

  test('looks at no more than four points a round, and carries on from there the next', () => {
    const blocked = [1, 2, 3, 4, 5].map((x) => ({ x: 10 + x, y: 2 }));
    const map = blocked.reduce(
      (walled, at) => withTerrain(walled, at, 'impassable'),
      openMap(20, 20),
    );
    const route = [there, ...blocked, { x: 5, y: 9 }];
    const memories = (leg: number, last: Cell): WalkMemory[] => [
      { tokenId: 'a', home: there, last, route, leg },
    ];
    const first = plan([person('a', 5, 5)], {
      map,
      scripts: [guard],
      memories: memories(0, there),
    });
    expect(first.moves).toStrictEqual([]);
    expect(first.places).toStrictEqual([{ tokenId: 'a', home: there, last: there, leg: 5 }]);
    const next = plan([person('a', 5, 5)], { map, scripts: [guard], memories: memories(5, there) });
    expect(next.moves).toStrictEqual([{ tokenId: 'a', to: { x: 5, y: 8 } }]);
    expect(next.places[0]?.leg).toBe(6);
  });

  test('goes back to its route from wherever it is put, and takes that place as its own', () => {
    const put = { x: 5, y: 12 };
    const result = plan([person('a', put.x, put.y)], {
      scripts: [guard],
      memories: [{ tokenId: 'a', home: there, last: { x: 5, y: 10 }, route: [there, far], leg: 1 }],
    });
    const path = cellsAlong(openMap(20, 20), put, far);
    expect(result.moves).toStrictEqual([{ tokenId: 'a', to: path[2] }]);
    expect(result.places).toStrictEqual([{ tokenId: 'a', home: put, last: path[2], leg: 1 }]);
  });

  describe('and the party', () => {
    const route = [there, far];
    const memories: WalkMemory[] = [{ tokenId: 'a', home: there, last: there, route, leg: 1 }];

    test.each([['watches', 'watch']] as const)(
      'stops for whoever is within two cells when it %s, and carries on when they are further',
      (_, reaction) => {
        const patrol = script({ behaviour: { kind: 'patrol' }, reaction });
        const stopped = plan([person('a', 5, 5), party(7, 5)], { scripts: [patrol], memories });
        expect(stopped).toStrictEqual({ moves: [], places: [] });
        const walks = plan([person('a', 5, 5), party(5, 8)], { scripts: [patrol], memories });
        expect(walks.moves).toStrictEqual([{ tokenId: 'a', to: { x: 8, y: 5 } }]);
      },
    );

    test('does not see a party it is not shown to', () => {
      const patrol = script({ behaviour: { kind: 'patrol' }, reaction: 'watch' });
      const unseen = plan([person('a', 5, 5, { visibleToParty: false }), party(7, 5)], {
        scripts: [patrol],
        memories,
      });
      expect(unseen.moves).toStrictEqual([{ tokenId: 'a', to: { x: 8, y: 5 } }]);
    });
  });
});
