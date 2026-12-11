import { describe, expect, it } from 'vitest';
import { blockingEdgesOnLine, clearOfPillars, pillars } from './references';
import { drawMap } from './visibilityFixtures';

const ROW = '           ';
const CELLS = ' . . . . . ';

describe('the brute-force references', () => {
  it('counts no blocking edge in an open room, whatever the slope', () => {
    const map = drawMap([ROW, CELLS, ROW, CELLS, ROW, CELLS, ROW]);
    expect(blockingEdgesOnLine(map, { x: 0, y: 0 }, { x: 4, y: 2 })).toBe(0);
    expect(blockingEdgesOnLine(map, { x: 4, y: 2 }, { x: 0, y: 0 })).toBe(0);
    expect(blockingEdgesOnLine(map, { x: 2, y: 1 }, { x: 2, y: 1 })).toBe(0);
  });

  it('counts each wall that a line crosses, on either axis, and none for windows or open doors', () => {
    const map = drawMap([
      ROW,
      ' . .#. . . ',
      ROW,
      ' . .#. . . ',
      ' ~ ~ ~ ~ ~ ',
      ' . .~. . . ',
      ROW,
    ]);
    expect(blockingEdgesOnLine(map, { x: 0, y: 0 }, { x: 4, y: 0 })).toBe(1);
    expect(blockingEdgesOnLine(map, { x: 4, y: 0 }, { x: 0, y: 0 })).toBe(1);
    expect(blockingEdgesOnLine(map, { x: 0, y: 1 }, { x: 4, y: 1 })).toBe(1);
    expect(blockingEdgesOnLine(map, { x: 0, y: 1 }, { x: 0, y: 2 })).toBe(0);
    expect(blockingEdgesOnLine(map, { x: 0, y: 1 }, { x: 4, y: 2 })).toBe(1);
  });

  it('counts the edges that meet at a corner when the line goes through it', () => {
    const map = drawMap([ROW, ' . . . . . ', ROW, ' .#. . . . ', ROW, CELLS, ROW]);
    expect(blockingEdgesOnLine(map, { x: 0, y: 0 }, { x: 2, y: 2 })).toBe(2);
    expect(blockingEdgesOnLine(map, { x: 2, y: 2 }, { x: 0, y: 0 })).toBe(2);
    expect(blockingEdgesOnLine(map, { x: 0, y: 0 }, { x: 1, y: 2 })).toBe(1);
  });

  it('thickens a wall into its edge and the two corners at its ends', () => {
    const map = drawMap([ROW, CELLS, ROW, ' .#. . . . ', ROW, CELLS, ROW]);
    expect(pillars(map, 2).sort()).toEqual([
      [2, 2],
      [2, 3],
      [2, 4],
    ]);
  });

  it('thickens a wall into scale + 1 tiles on a finer grid', () => {
    const map = drawMap([ROW, CELLS, ROW, ' .#. . . . ', ROW, CELLS, ROW]);
    expect(pillars(map, 4)).toHaveLength(5);
    expect(pillars(map, 4).every(([x]) => x === 4)).toBe(true);
  });

  it('shares the corner of two walls, and clears lines that keep a quarter of a cell away', () => {
    const map = drawMap([ROW, ' . . . . . ', '   #       ', ' . . . . . ', ROW, CELLS, ROW]);
    expect(pillars(map, 2)).toHaveLength(3);
    expect(clearOfPillars(pillars(map, 2), { x: 0, y: 0 }, { x: 4, y: 0 }, 2)).toBe(true);
    expect(clearOfPillars(pillars(map, 2), { x: 1, y: 0 }, { x: 1, y: 1 }, 2)).toBe(false);
    expect(clearOfPillars(pillars(map, 2), { x: 3, y: 0 }, { x: 3, y: 1 }, 2)).toBe(true);
    expect(clearOfPillars(pillars(map, 2), { x: 0, y: 1 }, { x: 4, y: 1 }, 2)).toBe(true);
    expect(clearOfPillars(pillars(map, 2), { x: 0, y: 0 }, { x: 2, y: 1 }, 2)).toBe(false);
  });
});
