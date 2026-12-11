import { describe, expect, it } from 'vitest';
import type { Cell } from '../../../../src/domain/board/edges';
import { buildOpacity, SIGHT_SCALE } from '../../../../src/domain/board/visibility/opacity';
import { shadowcast } from '../../../../src/domain/board/visibility/shadowcast';
import { openMap } from '../moveFixtures';
import { randomSightMap } from './randomSight';
import { blockingEdgesOnLine, clearOfPillars, pillars } from './references';
import { drawMap, pictureOf } from './visibilityFixtures';

const look = (rows: string[], origin: Cell, scale = 2): string[] => {
  const map = drawMap(rows);
  const seen = shadowcast(buildOpacity(map, scale), origin);
  return pictureOf(map, (x, y) => seen[y * map.width + x] === 1, origin);
};

const DOOR_ROOMS = ['###########', '#. . . . .#', '##### #####', '#. . . . .#', '###########'];

describe('shadowcast: fixed cases', () => {
  it('sees all of an open room from any cell, the corners and the middle included', () => {
    const rows = [
      '           ',
      ' . . . . . ',
      '           ',
      ' . . . . . ',
      '           ',
      ' . . . . . ',
      '           ',
    ];
    for (const origin of [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 0, y: 2 },
      { x: 4, y: 2 },
      { x: 2, y: 1 },
    ]) {
      expect(look(rows, origin).join('').replace('@', 'x')).toBe('xxxxxxxxxxxxxxx');
    }
  });

  it('casts a shadow behind a wall that widens with the distance', () => {
    const rows = [
      '               ',
      ' . . . . . . . ',
      '               ',
      ' . . . .#. . . ',
      '               ',
      ' . . . .#. . . ',
      '               ',
      ' . . . .#. . . ',
      '               ',
      ' . . . . . . . ',
      '               ',
    ];
    expect(look(rows, { x: 0, y: 2 })).toEqual([
      'xxxxx..',
      'xxxx...',
      '@xxx...',
      'xxxx...',
      'xxxxx..',
    ]);
  });

  it('does not see between two walls that meet at a corner of the line of sight', () => {
    const rows = ['       ', ' . . . ', '   #   ', ' .#. . ', '       ', ' . . . ', '       '];
    expect(look(rows, { x: 0, y: 0 })).toEqual(['@xx', 'x..', 'x..']);
  });

  it('sees only its own cell when walls close it in', () => {
    expect(look(['#####', '#.#.#', '#####'], { x: 0, y: 0 })).toEqual(['@.']);
  });

  it('sees down through a gap when standing in line with it', () => {
    const rows = [
      '###########',
      '#. . . . .#',
      '##### #####',
      '#. . . . .#',
      '##### #####',
      '#. . . . .#',
      '###########',
    ];
    expect(look(rows, { x: 2, y: 0 })).toEqual(['xx@xx', '..x..', '..x..']);
  });

  it('loses what a gap hides when looking at a slant, as the posts of the gap are thick', () => {
    expect(look(DOOR_ROOMS, { x: 0, y: 0 })).toEqual(['@xxxx', '.....']);
    expect(look(DOOR_ROOMS, { x: 1, y: 0 })).toEqual(['x@xxx', '.....']);
    expect(look(DOOR_ROOMS, { x: 0, y: 1 })).toEqual(['.....', '@xxxx']);
  });

  it('is cut by the end of a wall only when the line meets it', () => {
    const rows = [
      '           ',
      ' . . . . . ',
      '           ',
      ' . . . . . ',
      '   #       ',
      ' . . . . . ',
      '           ',
      ' . . . . . ',
      '           ',
    ];
    expect(look(rows, { x: 0, y: 0 })).toEqual(['@xxxx', 'xxxxx', 'x..xx', 'x...x']);
  });

  it('reaches the far side of the biggest map', () => {
    const map = openMap(60, 60);
    const seen = shadowcast(buildOpacity(map, 2), { x: 0, y: 0 });
    expect(seen).toHaveLength(3600);
    expect(seen.every((cell) => cell === 1)).toBe(true);
    expect(shadowcast(buildOpacity(map, 2), { x: 59, y: 59 }).every((cell) => cell === 1)).toBe(
      true,
    );
  });

  it('leaves its input alone', () => {
    const opacity = buildOpacity(drawMap(DOOR_ROOMS), 2);
    const before = [...opacity.opaque];
    shadowcast(opacity, { x: 1, y: 1 });
    expect([...opacity.opaque]).toEqual(before);
  });
});

describe('shadowcast: on the finer grid of four tiles to a cell', () => {
  it('sees through a door at a slant that the coarser grid refuses', () => {
    expect(look(DOOR_ROOMS, { x: 0, y: 0 }, 4)).toEqual(['@xxxx', '.....']);
    expect(look(DOOR_ROOMS, { x: 1, y: 0 }, 4)).toEqual(['x@xxx', '...x.']);
    expect(look(DOOR_ROOMS, { x: 0, y: 1 }, 4)).toEqual(['.....', '@xxxx']);
  });

  it('agrees with the coarser grid where no wall is grazed', () => {
    const wedge = [
      '               ',
      ' . . . . . . . ',
      '               ',
      ' . . . .#. . . ',
      '               ',
      ' . . . .#. . . ',
      '               ',
      ' . . . .#. . . ',
      '               ',
      ' . . . . . . . ',
      '               ',
    ];
    expect(look(wedge, { x: 0, y: 2 }, 4)).toEqual(look(wedge, { x: 0, y: 2 }, 2));
    const pinch = ['       ', ' . . . ', '   #   ', ' .#. . ', '       ', ' . . . ', '       '];
    expect(look(pinch, { x: 0, y: 0 }, 4)).toEqual(['@xx', 'x..', 'x..']);
    expect(look(['#####', '#.#.#', '#####'], { x: 0, y: 0 }, 4)).toEqual(['@.']);
  });
});

describe('shadowcast: the range', () => {
  it('stops the sweep after the given number of cells, and sees there as far as the whole sweep does', () => {
    const wholeRange = (seed: number, cells: number) => {
      const map = randomSightMap(seed);
      const opacity = buildOpacity(map, SIGHT_SCALE);
      const origin = { x: seed % map.width, y: (seed * 3) % map.height };
      const full = shadowcast(opacity, origin);
      const near = shadowcast(opacity, origin, cells);
      return Array.from(full, (cell, index) => {
        const dx = (index % map.width) - origin.x;
        const dy = Math.floor(index / map.width) - origin.y;
        const inRange = Math.max(Math.abs(dx), Math.abs(dy)) <= cells;
        return near[index] === (inRange ? cell : 0);
      }).every(Boolean);
    };
    for (let seed = 0; seed < 100; seed++) {
      for (const cells of [0, 1, 2, 5])
        expect(wholeRange(seed, cells), `${seed}, ${cells}`).toBe(true);
    }
  });
});

describe.each([2, 4])('shadowcast at scale %i: against the brute force', (scale) => {
  it('is symmetric, never sees what a wall hides, and sees what the thick walls leave clear, on 500 random maps', () => {
    let cells = 0;
    let agreeing = 0;
    const broken: string[] = [];
    for (let seed = 0; seed < 500; seed++) {
      const map = randomSightMap(seed);
      const opacity = buildOpacity(map, scale);
      const tiles = pillars(map, scale);
      const count = map.width * map.height;
      const from = Array.from({ length: count }, (_, index) =>
        shadowcast(opacity, { x: index % map.width, y: Math.floor(index / map.width) }),
      );
      for (let a = 0; a < count; a++) {
        for (let b = a + 1; b < count; b++) {
          if (from[a]?.[b] !== from[b]?.[a])
            broken.push(`${seed}: ${a} and ${b} are not symmetric`);
        }
      }
      const observers = [
        0,
        count - 1,
        (seed * 7) % count,
        (seed * 13 + 5) % count,
        map.width - 1,
        count - map.width,
      ];
      for (const a of observers) {
        const origin = { x: a % map.width, y: Math.floor(a / map.width) };
        for (let b = 0; b < count; b++) {
          const target = { x: b % map.width, y: Math.floor(b / map.width) };
          const sees = from[a]?.[b] === 1;
          const clear = blockingEdgesOnLine(map, origin, target) === 0;
          cells++;
          if (sees === clear) agreeing++;
          if (sees && !clear) broken.push(`${seed}: ${a} sees ${b} through a wall`);
          if (!sees && clear && clearOfPillars(tiles, origin, target, scale)) {
            broken.push(`${seed}: ${a} misses ${b}, whose line is clear of the walls`);
          }
        }
      }
    }
    console.log('agreement', scale, agreeing / cells, cells);
    expect(broken.slice(0, 5)).toEqual([]);
    expect(agreeing / cells).toBeGreaterThan(scale === 4 ? 0.95 : 0.9);
  }, 240_000);
});
