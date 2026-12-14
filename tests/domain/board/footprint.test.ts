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

  test('is false for a cell between cells', () => {
    expect(fitsAt(map(), 1, { x: 0.5, y: 0 })).toBe(false);
    expect(fitsAt(map(), 1, { x: 0, y: 0.5 })).toBe(false);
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

  test('is out of bounds when the square does not lie on the map, whoever is there', () => {
    expect(refusalToPlace(map(), [], 2, { x: 9, y: 0 })).toBe('out_of_bounds');
    expect(refusalToPlace(map(), [], 1, { x: -1, y: 0 })).toBe('out_of_bounds');
    expect(refusalToPlace(map(), [{ x: 9, y: 7, size: 1 }], 2, { x: 9, y: 7 })).toBe(
      'out_of_bounds',
    );
  });

  test('is occupied when it covers a cell of another token, at any of its cells', () => {
    for (const at of [
      { x: 4, y: 3 },
      { x: 5, y: 3 },
      { x: 4, y: 4 },
      { x: 5, y: 4 },
    ]) {
      expect(refusalToPlace(map(), [other()], 1, at)).toBe('occupied');
    }
    expect(refusalToPlace(map(), [other()], 2, { x: 3, y: 2 })).toBe('occupied');
    expect(refusalToPlace(map(), [{ x: 0, y: 0, size: 1 }, other()], 1, { x: 5, y: 4 })).toBe(
      'occupied',
    );
  });

  test('a token that only touches another one is no trouble', () => {
    expect(refusalToPlace(map(), [other()], 1, { x: 6, y: 3 })).toBeNull();
    expect(refusalToPlace(map(), [other()], 1, { x: 3, y: 4 })).toBeNull();
    expect(refusalToPlace(map(), [other()], 2, { x: 2, y: 3 })).toBeNull();
    expect(refusalToPlace(map(), [other()], 1, { x: 4, y: 5 })).toBeNull();
  });
});
