import { describe, expect, it } from 'vitest';
import { blockingEdgesOnLine } from './references';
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
});
