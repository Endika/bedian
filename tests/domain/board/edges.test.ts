import { describe, expect, test } from 'vitest';
import { edgeBetween, horizontalCount, sameEdge } from '../../../src/domain/board/edges';
import type { Edge } from '../../../src/domain/board/GridMap';

describe('the number of edges', () => {
  test('horizontal edges are one more row than the cells have', () => {
    expect(horizontalCount(5, 6)).toBe(35);
    expect(horizontalCount(40, 30)).toBe(1240);
  });
});

describe('the edge between two cells', () => {
  const between = (a: [number, number], b: [number, number]) =>
    edgeBetween(5, 6, { x: a[0], y: a[1] }, { x: b[0], y: b[1] });

  test('side by side is a vertical edge, the same from either cell', () => {
    expect(between([1, 2], [2, 2])).toStrictEqual({ axis: 'vertical', index: 2 * 6 + 2 });
    expect(between([2, 2], [1, 2])).toStrictEqual({ axis: 'vertical', index: 2 * 6 + 2 });
  });

  test('diagonals, the same cell and cells farther apart share no edge', () => {
    expect(between([1, 1], [2, 2])).toBeNull();
    expect(between([1, 1], [1, 1])).toBeNull();
    expect(between([1, 1], [3, 1])).toBeNull();
    expect(between([1, 1], [1, 3])).toBeNull();
  });

  test('a cell outside the map or between fractions has none', () => {
    expect(between([4, 0], [5, 0])).toBeNull();
    expect(between([-1, 0], [0, 0])).toBeNull();
    expect(between([0, 5], [0, 6])).toBeNull();
    expect(between([0, -1], [0, 0])).toBeNull();
    expect(edgeBetween(5, 6, { x: 0.5, y: 0 }, { x: 1.5, y: 0 })).toBeNull();
    expect(edgeBetween(5, 6, { x: 0, y: 0.5 }, { x: 0, y: 1.5 })).toBeNull();
  });
});

const wall: Edge = { kind: 'wall' };

describe('sameEdge', () => {
  test('compares kind and door state', () => {
    expect(sameEdge(wall, { kind: 'wall' })).toBe(true);
    expect(sameEdge(wall, { kind: 'window' })).toBe(false);
    expect(sameEdge({ kind: 'door', state: 'open' }, { kind: 'door', state: 'open' })).toBe(true);
    expect(sameEdge({ kind: 'door', state: 'open' }, { kind: 'door', state: 'locked' })).toBe(
      false,
    );
    expect(sameEdge({ kind: 'door', state: 'open' }, { kind: 'secretDoor', state: 'open' })).toBe(
      false,
    );
    expect(sameEdge(wall, { kind: 'door', state: 'open' })).toBe(false);
    expect(sameEdge({ kind: 'door', state: 'open' }, wall)).toBe(false);
  });
});
