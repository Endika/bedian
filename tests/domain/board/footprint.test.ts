import { describe, expect, test } from 'vitest';
import { fitsAt, footprintCells, refusalToPlace } from '../../../src/domain/board/footprint';
import { simpleMap } from './mapFixtures';

describe('fitsAt', () => {
  const map = () => simpleMap();

  test('is true only for whole squares on the map', () => {
    expect(fitsAt(map(), 10, { x: 0, y: 0 })).toBe(false);
    expect(fitsAt(map(), 8, { x: 0, y: 0 })).toBe(true);
    expect(fitsAt(map(), 8, { x: 2, y: 0 })).toBe(true);
    expect(fitsAt(map(), 8, { x: 3, y: 0 })).toBe(false);
    expect(fitsAt(map(), 8, { x: 0, y: 1 })).toBe(false);
    expect(fitsAt(map(), 1, { x: 9, y: 7 })).toBe(true);
    expect(fitsAt(map(), 1, { x: -1, y: 0 })).toBe(false);
    expect(fitsAt(map(), 1, { x: 0, y: -1 })).toBe(false);
  });
});

describe('footprintCells', () => {
  test('lists the cells a token covers, row by row', () => {
    expect(footprintCells({ x: 2, y: 3, size: 2 })).toEqual([
      { x: 2, y: 3 },
      { x: 3, y: 3 },
      { x: 2, y: 4 },
      { x: 3, y: 4 },
    ]);
    expect(footprintCells({ x: 0, y: 0, size: 1 })).toEqual([{ x: 0, y: 0 }]);
  });
});

describe('refusalToPlace', () => {
  const map = () => simpleMap();
  const other = () => ({ x: 4, y: 3, size: 2 });

  test('is null for a free square wholly on the map, whatever the ground', () => {
    expect(refusalToPlace(map(), [], 1, { x: 0, y: 0 })).toBeNull();
    expect(refusalToPlace(map(), [other()], 2, { x: 6, y: 5 })).toBeNull();
    expect(refusalToPlace(map(), [other()], 1, { x: 9, y: 7 })).toBeNull();
  });
});
