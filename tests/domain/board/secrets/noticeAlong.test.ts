import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Cell } from '../../../../src/domain/board/edges';
import type { GridMap, Light, Zone } from '../../../../src/domain/board/GridMap';
import {
  hasCheckedZone,
  type Noticer,
  noticeAlong,
} from '../../../../src/domain/board/secrets/noticeAlong';
import * as shadowcastModule from '../../../../src/domain/board/visibility/shadowcast';
import { srdPerception } from '../../../../src/domain/mechanics/srd/srdPerception';
import { srdVision } from '../../../../src/domain/mechanics/srd/srdVision';
import { drawMap, torch } from '../visibility/visibilityFixtures';

const rules = { vision: srdVision, perception: srdPerception };

const noticer = (overrides: Partial<Noticer> = {}): Noticer => ({
  size: 1,
  senses: { darkvisionFeet: 0 },
  conditions: [],
  exhaustion: 0,
  skillBonuses: new Map([
    ['perception', 2],
    ['investigation', 5],
  ]),
  ...overrides,
});

/** A map of one row, `width` cells wide, with `borders` as the characters of the borders by the column they stand on. */
function block(width: number, height: number, zones: Zone[], overrides: Partial<GridMap> = {}) {
  const rows = Array.from({ length: 2 * height + 1 }, (_, row) =>
    Array.from({ length: 2 * width + 1 }, (_, column) =>
      row % 2 === 1 && column % 2 === 1 ? '.' : ' ',
    ).join(''),
  );
  return drawMap(rows, { ambientLight: 'bright', zones, ...overrides });
}

function strip(
  width: number,
  borders: Readonly<Record<number, string>>,
  overrides: Partial<GridMap>,
) {
  const blank = ' '.repeat(2 * width + 1);
  const middle = Array.from({ length: 2 * width + 1 }, (_, column) =>
    column % 2 === 1 ? '.' : (borders[column / 2] ?? ' '),
  ).join('');
  return drawMap([blank, middle, blank], { ambientLight: 'bright', ...overrides });
}

const zone = (id: string, cells: number[], overrides: Partial<Zone> = {}): Zone => ({
  id,
  kind: 'trap',
  name: id,
  dc: 12,
  skillId: null,
  cells,
  ...overrides,
});

const along = (...xs: number[]): Cell[] => xs.map((x) => ({ x, y: 0 }));

const run = (map: GridMap, path: Cell[], who: Partial<Noticer> = {}) =>
  noticeAlong(map, path, noticer(who), rules);

const open = (zones: Zone[], overrides: Partial<GridMap> = {}) =>
  strip(14, {}, { zones, ...overrides });

afterEach(() => vi.restoreAllMocks());

describe('noticeAlong: what is checked', () => {
  it('finds nothing on a map without zones', () => {
    expect(run(open([]), along(0, 1))).toEqual([]);
  });

  it('checks only a trap or a secret that has a difficulty', () => {
    const map = open([
      zone('mute', [1], { dc: null }),
      zone('mute-secret', [1], { kind: 'secret', dc: null }),
      zone('room', [1, 2], { kind: 'area' }),
      zone('trigger', [1], { kind: 'trigger' }),
      zone('secret', [1], { kind: 'secret' }),
      zone('trap', [1]),
    ]);
    expect(run(map, along(0)).map(({ zoneId }) => zoneId)).toEqual(['secret', 'trap']);
  });

  it('checks the zone against its difficulty, which a score that meets it passes', () => {
    const map = open([zone('equal', [1], { dc: 12 }), zone('above', [1], { dc: 13 })]);
    expect(run(map, along(0))).toEqual([
      { zoneId: 'equal', score: 12, dc: 12, found: true, at: { x: 0, y: 0 } },
      { zoneId: 'above', score: 12, dc: 13, found: false, at: { x: 0, y: 0 } },
    ]);
  });

  it('lists the zones in the order of the map and leaves out the unseen ones', () => {
    const map = open([zone('far', [13]), zone('b', [2]), zone('a', [1])]);
    expect(run(map, along(0)).map(({ zoneId }) => zoneId)).toEqual(['b', 'a']);
  });
});

describe('hasCheckedZone', () => {
  it('is whether any zone is a trap or a secret with a difficulty, whatever the others are', () => {
    expect(hasCheckedZone({ zones: [] })).toBe(false);
    expect(
      hasCheckedZone({
        zones: [
          zone('a', [1], { dc: null }),
          zone('b', [1], { kind: 'trigger' }),
          zone('c', [1], { kind: 'area' }),
        ],
      }),
    ).toBe(false);
    expect(hasCheckedZone({ zones: [zone('a', [1], { kind: 'trigger' }), zone('b', [1])] })).toBe(
      true,
    );
    expect(hasCheckedZone({ zones: [zone('s', [1], { kind: 'secret' })] })).toBe(true);
  });
});

describe('a zone the database could not keep a mark of', () => {
  const ids = (zones: Zone[]) => run(open(zones), along(0)).map(({ zoneId }) => zoneId);

  it('is not checked when its difficulty is outside 1 to 30, and is at the limits', () => {
    const zones = [0, 1, 30, 31, -5, 99].map((dc) => zone(`dc${dc}`, [1], { dc }));
    expect(ids(zones)).toEqual(['dc1', 'dc30']);
    expect(hasCheckedZone({ zones: [zone('a', [1], { dc: 0 }), zone('b', [1], { dc: 31 })] })).toBe(
      false,
    );
  });

  it('is not checked when its id is empty or longer than 64, and is at the limits', () => {
    const zones = ['', 'a', 'b'.repeat(64), 'c'.repeat(65)].map((id) => zone(id, [1]));
    expect(ids(zones)).toEqual(['a', 'b'.repeat(64)]);
    expect(hasCheckedZone({ zones: [zone('', [1]), zone('c'.repeat(65), [1])] })).toBe(false);
  });
});

describe('noticeAlong: distance', () => {
  it('reaches 10 feet, in a straight line, and no farther', () => {
    const map = open([zone('two', [2]), zone('three', [3])]);
    expect(run(map, along(0)).map(({ zoneId }) => zoneId)).toEqual(['two']);
  });

  it('measures a diagonal by the straight line, as sight does', () => {
    const map = block(5, 3, [
      zone('near', [1 * 5 + 1]),
      zone('knight', [1 * 5 + 2]),
      zone('corner', [2 * 5 + 2]),
    ]);
    expect(run(map, [{ x: 0, y: 0 }]).map(({ zoneId }) => zoneId)).toEqual(['near']);
  });

  it('notices the cells of the zone that are near, whatever the rest of it', () => {
    const map = open([zone('long', [2, 9, 10])]);
    expect(run(map, along(0)).map(({ zoneId }) => zoneId)).toEqual(['long']);
    expect(run(map, along(13))).toEqual([]);
  });
});

describe('noticeAlong: the path', () => {
  const map = open([zone('mid', [8, 9])]);

  it('counts the cell it leaves from', () => {
    expect(run(open([zone('here', [1])]), along(0, 5, 6))[0]?.at).toEqual({ x: 0, y: 0 });
  });

  it('notices what is only near the middle of the path, and says where', () => {
    expect(run(map, along(0, 4, 7, 12))).toEqual([
      { zoneId: 'mid', score: 12, dc: 12, found: true, at: { x: 7, y: 0 } },
    ]);
  });

  it('leaves out what the path never gets near', () => {
    expect(run(map, along(0, 4, 5))).toEqual([]);
    expect(run(map, [])).toEqual([]);
  });

  it('counts the last cell of the path', () => {
    expect(run(map, along(0, 4, 7))[0]?.at).toEqual({ x: 7, y: 0 });
  });

  it('keeps the first position when several give the same score', () => {
    expect(run(map, along(6, 7, 8, 9))[0]?.at).toEqual({ x: 6, y: 0 });
  });

  it('counts the whole footprint at every position', () => {
    const big = open([zone('side', [3])]);
    expect(run(big, along(0), { size: 2 }).map(({ at }) => at)).toEqual([{ x: 0, y: 0 }]);
    expect(run(big, along(0), { size: 1 })).toEqual([]);
    const column = block(3, 5, [zone('low', [4 * 3 + 1])]);
    expect(run(column, [{ x: 0, y: 0 }], { size: 2 })).toEqual([]);
    expect(run(column, [{ x: 0, y: 1 }], { size: 2 }).map(({ zoneId }) => zoneId)).toEqual(['low']);
  });
});

describe('noticeAlong: the best score of the path', () => {
  const dimRoom = (): GridMap =>
    open([zone('floor', [13], { dc: 10 }), zone('room', [0, 7, 8, 13], { kind: 'area' })], {
      ambientLight: 'dim',
    });
  const withSight = { senses: { darkvisionFeet: 30 } };

  it('takes the position from which the zone is best made out', () => {
    expect(run(dimRoom(), along(0), withSight).map(({ score }) => score)).toEqual([7]);
    expect(run(dimRoom(), along(0, 7, 0), withSight)).toEqual([
      { zoneId: 'floor', score: 12, dc: 10, found: true, at: { x: 7, y: 0 } },
    ]);
  });

  it('does not let a worse position replace a better one', () => {
    expect(run(dimRoom(), along(7, 0), withSight)[0]).toMatchObject({
      score: 12,
      at: { x: 7, y: 0 },
    });
  });

  it('keeps the first of two equal scores', () => {
    expect(run(dimRoom(), along(7, 8), withSight)[0]?.at).toEqual({ x: 7, y: 0 });
  });

  it('keeps a negative score', () => {
    const map = open([zone('far', [1], { dc: 10 })]);
    const [result] = run(map, along(0), {
      exhaustion: 6,
      skillBonuses: new Map([['perception', -3]]),
    });
    expect(result).toMatchObject({ score: -5, found: false });
  });
});

describe('noticeAlong: looking on purpose', () => {
  const looking = (map: GridMap, natural: number, who: Partial<Noticer> = {}) =>
    noticeAlong(map, along(0), noticer(who), { ...rules, natural }).map(({ score }) => score);

  it('scores the number of the die plus the bonus, with the light and the line against it', () => {
    expect(looking(open([zone('z', [1])]), 9)).toEqual([11]);
    expect(looking(open([zone('z', [1])], { ambientLight: 'dim' }), 9)).toEqual([6]);
    expect(looking(open([zone('z', [1])]), 0)).toEqual([2]);
  });

  it('makes found whatever meets the difficulty and nothing less', () => {
    const map = open([zone('z', [1], { dc: 11 })]);
    expect(noticeAlong(map, along(0), noticer(), { ...rules, natural: 9 })[0]?.found).toBe(true);
    expect(noticeAlong(map, along(0), noticer(), { ...rules, natural: 8 })[0]?.found).toBe(false);
  });
});

describe('noticeAlong: light', () => {
  const dark = (zones: Zone[], lights: Light[] = []) =>
    open(zones, { ambientLight: 'dark', lights });
  const scoreOf = (map: GridMap, who: Partial<Noticer> = {}) =>
    run(map, along(0), who).map(({ score }) => score);

  it('scores 12 in bright light and 7 in dim light', () => {
    expect(scoreOf(open([zone('z', [1])]))).toEqual([12]);
    expect(scoreOf(open([zone('z', [1])], { ambientLight: 'dim' }))).toEqual([7]);
  });

  it('makes out the dark close up as dim light and, with darkvision, dim light as bright', () => {
    expect(scoreOf(dark([zone('z', [2])]))).toEqual([7]);
    const dimMap = open([zone('z', [2])], { ambientLight: 'dim' });
    expect(scoreOf(dimMap, { senses: { darkvisionFeet: 30 } })).toEqual([12]);
    expect(scoreOf(dimMap, { senses: { darkvisionFeet: 5 } })).toEqual([7]);
  });

  it('notices nothing in the dark that it cannot make out', () => {
    const room = open([zone('z', [12]), zone('room', [0, 1, 2, 12], { kind: 'area' })]);
    expect(run({ ...room, ambientLight: 'dark' }, along(0))).toEqual([]);
    const lamp = { ...room, ambientLight: 'dark' as const, lights: [torch(13, 0, 0, 10)] };
    expect(run(lamp, along(0)).map(({ score }) => score)).toEqual([7]);
  });

  it('uses the light of the cell of the zone, not that of the creature', () => {
    const map = dark([zone('z', [2])], [torch(2, 0, 10, 0)]);
    expect(scoreOf(map)).toEqual([12]);
  });
});

describe('noticeAlong: a zone seen in several lights', () => {
  it('takes the best of the cells that it reads', () => {
    const lamp = open([zone('z', [1, 2])], { ambientLight: 'dim', lights: [torch(2, 0, 0, 0)] });
    expect(run(lamp, along(0)).map(({ score }) => score)).toEqual([12]);
    const farLamp = open([zone('z', [1, 2])], { ambientLight: 'dim', lights: [torch(1, 0, 0, 0)] });
    expect(run(farLamp, along(0)).map(({ score }) => score)).toEqual([12]);
  });
});

describe('noticeAlong: a clear line', () => {
  const zones = [zone('z', [2])];

  it.each([
    ['wall', '#'],
    ['closed door', 'd'],
    ['locked door', 'l'],
    ['secret door', 's'],
    ['open secret door', 'u'],
  ])('is cut by a %s', (_, border) => {
    expect(run(strip(14, { 1: border }, { zones }), along(0))).toEqual([]);
  });

  it.each([
    ['window', '~'],
    ['open door', 'o'],
    ['nothing', ' '],
  ])('is kept through a %s', (_, border) => {
    expect(run(strip(14, { 1: border }, { zones }), along(0))).toHaveLength(1);
  });

  it('notices the zone from the side of the wall that sees it', () => {
    const map = strip(14, { 1: '#' }, { zones });
    expect(run(map, along(0, 1))).toHaveLength(1);
  });
});

describe('noticeAlong: the same area', () => {
  const far = 12;

  it('notices what lies in the room however far, with a clear line', () => {
    const map = open([zone('trap', [far]), zone('room', [0, 1, far], { kind: 'area' })]);
    expect(run(map, along(0)).map(({ zoneId }) => zoneId)).toEqual(['trap']);
  });

  it('does not notice what lies in another area, or in none', () => {
    const other = open([
      zone('trap', [far]),
      zone('room', [0, 1], { kind: 'area' }),
      zone('hall', [far], { kind: 'area' }),
    ]);
    expect(run(other, along(0))).toEqual([]);
    const none = open([zone('trap', [far]), zone('room', [1], { kind: 'area' })]);
    expect(run(none, along(0))).toEqual([]);
    const outside = open([zone('trap', [far]), zone('room', [far], { kind: 'area' })]);
    expect(run(outside, along(0))).toEqual([]);
  });

  it('counts the area it stands in on any row of the map', () => {
    const row = 2 * 14;
    const map = block(14, 3, [
      zone('trap', [row + far]),
      zone('room', [row, row + far], { kind: 'area' }),
    ]);
    expect(run(map, [{ x: 0, y: 2 }]).map(({ zoneId }) => zoneId)).toEqual(['trap']);
  });

  it('does not take the zone of a trap or a secret it stands in for a room', () => {
    const map = open([zone('trap', [far]), zone('long', [0, far], { kind: 'secret' })]);
    expect(run(map, along(0)).map(({ zoneId }) => zoneId)).toEqual(['long']);
  });

  it('does not see through a wall because of the area', () => {
    const map = strip(
      14,
      { 3: '#' },
      { zones: [zone('trap', [far]), zone('room', [0, far], { kind: 'area' })] },
    );
    expect(run(map, along(0))).toEqual([]);
  });

  it('counts the area of any cell of the footprint', () => {
    const map = open([zone('trap', [far]), zone('room', [1, far], { kind: 'area' })]);
    expect(run(map, along(0), { size: 2 }).map(({ zoneId }) => zoneId)).toEqual(['trap']);
  });
});

describe('noticeAlong: the creature', () => {
  const map = open([zone('z', [1]), zone('hunch', [1], { skillId: 'investigation' })]);
  const scores = (who: Partial<Noticer>) =>
    run(map, along(0), who).map(({ zoneId, score }) => [zoneId, score]);

  it('uses the skill of the zone, and Perception when it names none', () => {
    expect(scores({})).toEqual([
      ['z', 12],
      ['hunch', 15],
    ]);
  });

  it('has no bonus in a skill it lacks', () => {
    expect(scores({ skillBonuses: new Map() })).toEqual([
      ['z', 10],
      ['hunch', 10],
    ]);
  });

  it.each(['blinded', 'incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'])(
    'notices nothing when %s',
    (id) => {
      expect(run(map, along(0), { conditions: [id] })).toEqual([]);
    },
  );

  it('is at a disadvantage when poisoned and loses 2 per level of exhaustion', () => {
    expect(scores({ conditions: ['poisoned'] })[0]).toEqual(['z', 7]);
    expect(scores({ exhaustion: 2 })[0]).toEqual(['z', 8]);
  });
});

describe('noticeAlong: a clue', () => {
  const clue = (sense: 'sight' | 'sound' | 'smell', feet = 10) => ({
    text: 'Un olor a humo',
    sense,
    feet,
  });
  const scores = (map: GridMap, who: Partial<Noticer> = {}, at = along(0)) =>
    run(map, at, who).map(({ zoneId, score }) => [zoneId, score]);

  it('reaches as far as its own feet, and the rules when it has none', () => {
    const map = open([
      zone('short', [3], { clue: clue('sight', 10) }),
      zone('long', [3], { clue: clue('sight', 15) }),
      zone('plain', [3]),
    ]);
    expect(run(map, along(0)).map(({ zoneId }) => zoneId)).toEqual(['long']);
    const wide = open([zone('wide', [12], { clue: clue('smell', 60) })]);
    expect(scores(wide)).toEqual([['wide', 12]]);
    expect(scores(open([zone('edge', [3], { clue: clue('sound', 5) })]))).toEqual([]);
  });

  it('is made out by sight, in the light and along a clear line, as a zone without a clue', () => {
    const dim = open([zone('z', [1], { clue: clue('sight') })], { ambientLight: 'dim' });
    expect(scores(dim)).toEqual([['z', 7]]);
    const dark = open([zone('z', [12], { clue: clue('sight', 60) })], { ambientLight: 'dark' });
    expect(scores(dark)).toEqual([]);
    const walled = strip(14, { 1: '#' }, { zones: [zone('z', [2], { clue: clue('sight') })] });
    expect(run(walled, along(0))).toEqual([]);
  });

  it.each(['sound', 'smell'] as const)(
    'is made out by %s in the dark, whatever the light',
    (sense) => {
      const map = open([zone('z', [2], { clue: clue(sense) })], { ambientLight: 'dark' });
      expect(scores(map)).toEqual([['z', 12]]);
      expect(scores(map, { senses: { darkvisionFeet: 60 } })).toEqual([['z', 12]]);
    },
  );

  it.each(['sound', 'smell'] as const)(
    'is made out by %s through a wall, with disadvantage',
    (sense) => {
      const zones = [zone('z', [2], { clue: clue(sense) })];
      for (const border of ['#', 'd', 's']) {
        expect(scores(strip(14, { 1: border }, { zones }))).toEqual([['z', 7]]);
      }
      expect(scores(strip(14, { 1: 'o' }, { zones }))).toEqual([['z', 12]]);
    },
  );

  it('is not heard by a deafened creature, and is smelled by it', () => {
    const map = open([
      zone('ear', [2], { clue: clue('sound') }),
      zone('nose', [2], { clue: clue('smell') }),
    ]);
    expect(scores(map, { conditions: ['deafened'] })).toEqual([['nose', 12]]);
  });

  it('is not seen by a blinded creature, and is heard and smelled by it', () => {
    const map = open([
      zone('eye', [2], { clue: clue('sight') }),
      zone('ear', [2], { clue: clue('sound') }),
      zone('nose', [2], { clue: clue('smell') }),
    ]);
    expect(scores(map, { conditions: ['blinded'] })).toEqual([
      ['ear', 12],
      ['nose', 12],
    ]);
  });

  it('shares what ails a creature across the senses: poison and exhaustion take off, a stun takes all', () => {
    const map = open([
      zone('ear', [2], { clue: clue('sound') }),
      zone('nose', [2], { clue: clue('smell') }),
    ]);
    expect(scores(map, { conditions: ['poisoned'] })).toEqual([
      ['ear', 7],
      ['nose', 7],
    ]);
    expect(scores(map, { exhaustion: 2 })).toEqual([
      ['ear', 8],
      ['nose', 8],
    ]);
    expect(scores(map, { conditions: ['unconscious'] })).toEqual([]);
  });

  it('lets a sense look past the area of the room like any other', () => {
    const room = open([
      zone('z', [12], { clue: clue('sound', 5) }),
      zone('room', [0, 1, 2, 12], { kind: 'area' }),
    ]);
    expect(scores(room)).toEqual([['z', 12]]);
  });

  it('uses the skill of the zone for any sense', () => {
    const map = open([zone('z', [1], { skillId: 'investigation', clue: clue('smell') })]);
    expect(scores(map)).toEqual([['z', 15]]);
  });
});

describe('noticeAlong: work done', () => {
  const sweeps = () => {
    const calls: { origin: Cell; maxCells: number | undefined }[] = [];
    const real = shadowcastModule.shadowcast;
    vi.spyOn(shadowcastModule, 'shadowcast').mockImplementation((opacity, origin, maxCells) => {
      calls.push({ origin, maxCells });
      return real(opacity, origin, maxCells);
    });
    return calls;
  };

  it('looks once from each cell, however many positions cover it', () => {
    const calls = sweeps();
    run(open([zone('z', [2])]), along(0, 1, 0, 1));
    expect(calls).toEqual([
      { origin: { x: 0, y: 0 }, maxCells: 2 },
      { origin: { x: 1, y: 0 }, maxCells: 1 },
    ]);
  });

  it('does not look from a cell with nothing to notice near it', () => {
    const calls = sweeps();
    run(open([zone('z', [4])]), along(0, 1, 2));
    expect(calls.map(({ origin }) => origin.x)).toEqual([2]);
  });

  it.each([
    [2 * 6 + 0, 2],
    [0 * 6 + 2, 2],
    [2 * 6 + 4, 2],
    [4 * 6 + 2, 2],
    [3 * 6 + 3, 1],
    [2 * 6 + 2, 0],
  ])('looks as far as the farthest cell it reads: from (2, 2) to cell %i', (cell, cells) => {
    const calls = sweeps();
    run(block(6, 6, [zone('z', [cell])]), [{ x: 2, y: 2 }]);
    expect(calls.map(({ maxCells }) => maxCells)).toEqual([cells]);
  });

  it('looks as far as the rest of the area it stands in', () => {
    const calls = sweeps();
    run(open([zone('z', [1, 12]), zone('room', [0, 12], { kind: 'area' })]), along(0));
    expect(calls.map(({ maxCells }) => maxCells)).toEqual([12]);
  });
});
