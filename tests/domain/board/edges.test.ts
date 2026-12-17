import { describe, expect, test } from 'vitest';
import {
  edgeBetween,
  emptyEdges,
  horizontalCount,
  horizontalIndex,
  NO_EDGE,
  sameEdge,
  verticalCount,
  verticalIndex,
} from '../../../src/domain/board/edges';
import type { Edge } from '../../../src/domain/board/GridMap';

describe('the number of edges', () => {
  test('horizontal edges are one more row than the cells have', () => {
    expect(horizontalCount(5, 6)).toBe(35);
    expect(horizontalCount(40, 30)).toBe(1240);
  });

  test('vertical edges are one more column than the cells have', () => {
    expect(verticalCount(5, 6)).toBe(36);
    expect(verticalCount(40, 30)).toBe(1230);
  });
});

test('the indices count row by row', () => {
  expect(horizontalIndex(5, 0, 0)).toBe(0);
  expect(horizontalIndex(5, 4, 0)).toBe(4);
  expect(horizontalIndex(5, 0, 1)).toBe(5);
  expect(horizontalIndex(5, 2, 6)).toBe(32);
  expect(verticalIndex(5, 0, 0)).toBe(0);
  expect(verticalIndex(5, 5, 0)).toBe(5);
  expect(verticalIndex(5, 0, 1)).toBe(6);
  expect(verticalIndex(5, 2, 5)).toBe(32);
});

test('the last index of each axis is the last edge', () => {
  expect(horizontalIndex(5, 4, 6)).toBe(horizontalCount(5, 6) - 1);
  expect(verticalIndex(5, 5, 5)).toBe(verticalCount(5, 6) - 1);
});

test('an empty map has no edge of any kind', () => {
  const edges = emptyEdges(5, 6);
  expect(edges.horizontal).toHaveLength(35);
  expect(edges.vertical).toHaveLength(36);
  expect(edges.horizontal.every((edge) => edge === NO_EDGE)).toBe(true);
  expect(edges.vertical.every((edge) => edge === NO_EDGE)).toBe(true);
  expect(NO_EDGE).toStrictEqual({ kind: 'none' });
});

describe('the edge between two cells', () => {
  const between = (a: [number, number], b: [number, number]) =>
    edgeBetween(5, 6, { x: a[0], y: a[1] }, { x: b[0], y: b[1] });

  test('side by side is a vertical edge, the same from either cell', () => {
    expect(between([1, 2], [2, 2])).toStrictEqual({ axis: 'vertical', index: 2 * 6 + 2 });
    expect(between([2, 2], [1, 2])).toStrictEqual({ axis: 'vertical', index: 2 * 6 + 2 });
  });

  test('one over the other is a horizontal edge, the same from either cell', () => {
    expect(between([1, 2], [1, 3])).toStrictEqual({ axis: 'horizontal', index: 3 * 5 + 1 });
    expect(between([1, 3], [1, 2])).toStrictEqual({ axis: 'horizontal', index: 3 * 5 + 1 });
  });

  test('the edges on the border of the map are reached from the cells next to them', () => {
    expect(between([0, 0], [1, 0])).toStrictEqual({ axis: 'vertical', index: 1 });
    expect(between([3, 5], [4, 5])).toStrictEqual({ axis: 'vertical', index: 5 * 6 + 4 });
    expect(between([0, 4], [0, 5])).toStrictEqual({ axis: 'horizontal', index: 5 * 5 });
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
