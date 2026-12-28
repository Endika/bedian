import { describe, expect, test } from 'vitest';
import { withBreach } from '../../../src/domain/board/breach';
import { edgeAt } from '../../../src/domain/board/doors';
import { type Cell, edgeBetween } from '../../../src/domain/board/edges';
import type { Edge, GridMap } from '../../../src/domain/board/GridMap';
import { openMap, withEdge } from './moveFixtures';

const WALL: Edge = { kind: 'wall' };

/** A wall from top to bottom between columns 3 and 4. */
const walled = (edge: Edge = WALL): GridMap =>
  Array.from({ length: 8 }, (_, y) => y).reduce(
    (map, y) => withEdge(map, { x: 3, y }, { x: 4, y }, edge),
    openMap(8, 8),
  );
const isOpen = (map: GridMap | null, a: Cell, b: Cell) =>
  map && edgeAt(map, edgeBetween(8, 8, a, b) as never)?.kind === 'none';
const gaps = (map: GridMap | null) =>
  Array.from({ length: 8 }, (_, y) => y).filter((y) => isOpen(map, { x: 3, y }, { x: 4, y }));

describe('a hole in a wall', () => {
  test('opens only the way from one cell to the other', () => {
    expect(gaps(withBreach(walled(), { x: 3, y: 4 }, { x: 4, y: 4 }, false))).toStrictEqual([4]);
    expect(gaps(withBreach(walled(), { x: 6, y: 4 }, { x: 1, y: 4 }, false))).toStrictEqual([4]);
  });

  test.each<Edge>([
    { kind: 'window' },
    { kind: 'door', state: 'locked' },
    { kind: 'secretDoor', state: 'closed' },
  ])('takes away a $kind as well', (edge) => {
    expect(gaps(withBreach(walled(edge), { x: 3, y: 2 }, { x: 4, y: 2 }, false))).toStrictEqual([
      2,
    ]);
  });

  test('is three cells wide when it is a big one, and no wider than the map', () => {
    expect(gaps(withBreach(walled(), { x: 3, y: 4 }, { x: 4, y: 4 }, true))).toStrictEqual([
      3, 4, 5,
    ]);
    expect(gaps(withBreach(walled(), { x: 3, y: 0 }, { x: 4, y: 0 }, true))).toStrictEqual([0, 1]);
    expect(gaps(withBreach(walled(), { x: 3, y: 7 }, { x: 4, y: 7 }, true))).toStrictEqual([6, 7]);
  });

  test('is wide across a floor or a ceiling too', () => {
    const map = [2, 3, 4, 5].reduce(
      (made, x) => withEdge(made, { x, y: 3 }, { x, y: 4 }, WALL),
      openMap(8, 8),
    );
    const broken = withBreach(map, { x: 4, y: 3 }, { x: 4, y: 4 }, true);
    expect([2, 3, 4, 5].map((x) => isOpen(broken, { x, y: 3 }, { x, y: 4 }))).toStrictEqual([
      false,
      true,
      true,
      true,
    ]);
  });

  test('leaves rubble where there was rock, and no slanted wall', () => {
    const map = openMap(8, 8);
    const rock: GridMap = {
      ...map,
      terrain: map.terrain.map((_, cell) => (cell % 8 === 4 ? 'impassable' : 'water')),
      diagonals: map.diagonals.map((_, cell) => (cell % 8 === 5 ? 'slash' : 'none')),
    };
    const broken = withBreach(rock, { x: 3, y: 2 }, { x: 6, y: 2 }, false);
    const row = (y: number) => broken?.terrain.slice(y * 8 + 3, y * 8 + 7);
    expect(row(2)).toStrictEqual(['water', 'difficult', 'water', 'water']);
    expect(row(3)).toStrictEqual(['water', 'impassable', 'water', 'water']);
    expect(broken?.diagonals.filter((one) => one === 'slash')).toHaveLength(7);
    expect(broken?.diagonals[2 * 8 + 5]).toBe('none');
  });

  test('is none where nothing stands in the way, or from afar', () => {
    expect(withBreach(walled(), { x: 1, y: 4 }, { x: 3, y: 4 }, true)).toBeNull();
    expect(withBreach(walled(), { x: 0, y: 4 }, { x: 6, y: 4 }, false)).not.toBeNull();
    expect(withBreach(walled(), { x: 0, y: 4 }, { x: 7, y: 4 }, false)).toBeNull();
    const level = withEdge(openMap(8, 8), { x: 2, y: 3 }, { x: 2, y: 4 }, WALL);
    expect(withBreach(level, { x: 2, y: 0 }, { x: 2, y: 7 }, false)).toBeNull();
  });
});
