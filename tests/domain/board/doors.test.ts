import { describe, expect, test } from 'vitest';
import {
  cellsBesideEdge,
  edgeAt,
  touchesEdge,
  withEdgeAt,
  workDoor,
} from '../../../src/domain/board/doors';
import { horizontalIndex, verticalIndex } from '../../../src/domain/board/edges';
import type { Edge } from '../../../src/domain/board/GridMap';
import { mover, openMap } from './moveFixtures';

const map = openMap(6, 4);

describe('edgeAt', () => {
  test('reads a horizontal and a vertical edge', () => {
    const wall: Edge = { kind: 'wall' };
    const set = withEdgeAt(
      withEdgeAt(map, { axis: 'horizontal', index: 7 }, wall),
      { axis: 'vertical', index: 9 },
      { kind: 'window' },
    );
    expect(edgeAt(set, { axis: 'horizontal', index: 7 })).toEqual(wall);
    expect(edgeAt(set, { axis: 'vertical', index: 9 })).toEqual({ kind: 'window' });
    expect(edgeAt(set, { axis: 'horizontal', index: 6 })).toEqual({ kind: 'none' });
  });

  test('knows where the lists end: 30 horizontal and 28 vertical edges in 6 by 4', () => {
    expect(edgeAt(map, { axis: 'horizontal', index: 29 })).toEqual({ kind: 'none' });
    expect(edgeAt(map, { axis: 'horizontal', index: 30 })).toBeNull();
    expect(edgeAt(map, { axis: 'vertical', index: 27 })).toEqual({ kind: 'none' });
    expect(edgeAt(map, { axis: 'vertical', index: 28 })).toBeNull();
    expect(edgeAt(map, { axis: 'vertical', index: 0 })).toEqual({ kind: 'none' });
    expect(edgeAt(map, { axis: 'horizontal', index: -1 })).toBeNull();
    expect(edgeAt(map, { axis: 'horizontal', index: 1.5 })).toBeNull();
    expect(edgeAt(map, { axis: 'horizontal', index: Number.NaN })).toBeNull();
  });
});

describe('withEdgeAt', () => {
  test('changes one edge and nothing else, leaving the original alone', () => {
    const before = structuredClone(map);
    const set = withEdgeAt(map, { axis: 'vertical', index: 3 }, { kind: 'wall' });
    expect(set.edges.vertical.filter((edge) => edge.kind === 'wall')).toHaveLength(1);
    expect(set.edges.vertical[3]).toEqual({ kind: 'wall' });
    expect(set.edges.horizontal).toEqual(map.edges.horizontal);
    expect(map).toEqual(before);
    expect(set.width).toBe(6);
  });

  test('changes a horizontal edge too', () => {
    const set = withEdgeAt(map, { axis: 'horizontal', index: 0 }, { kind: 'wall' });
    expect(set.edges.horizontal[0]).toEqual({ kind: 'wall' });
    expect(set.edges.vertical).toEqual(map.edges.vertical);
  });
});

describe('cellsBesideEdge', () => {
  test('a horizontal edge divides the cell above from the cell below', () => {
    expect(cellsBesideEdge(map, { axis: 'horizontal', index: horizontalIndex(6, 2, 3) })).toEqual([
      { x: 2, y: 2 },
      { x: 2, y: 3 },
    ]);
  });

  test('a vertical edge divides the cell on the left from the cell on the right', () => {
    expect(cellsBesideEdge(map, { axis: 'vertical', index: verticalIndex(6, 4, 2) })).toEqual([
      { x: 3, y: 2 },
      { x: 4, y: 2 },
    ]);
  });

  test('an edge on the border has the outside on one side', () => {
    expect(cellsBesideEdge(map, { axis: 'horizontal', index: 1 })).toEqual([
      { x: 1, y: -1 },
      { x: 1, y: 0 },
    ]);
    expect(cellsBesideEdge(map, { axis: 'vertical', index: verticalIndex(6, 6, 1) })).toEqual([
      { x: 5, y: 1 },
      { x: 6, y: 1 },
    ]);
  });
});

describe('touchesEdge', () => {
  const door = { axis: 'vertical', index: verticalIndex(6, 3, 1) } as const;

  test('is true from either side of the edge', () => {
    expect(touchesEdge(map, mover(2, 1), door)).toBe(true);
    expect(touchesEdge(map, mover(3, 1), door)).toBe(true);
  });

  test('is false one cell farther away, and in the next row', () => {
    expect(touchesEdge(map, mover(1, 1), door)).toBe(false);
    expect(touchesEdge(map, mover(4, 1), door)).toBe(false);
    expect(touchesEdge(map, mover(2, 2), door)).toBe(false);
    expect(touchesEdge(map, mover(2, 0), door)).toBe(false);
  });

  test('a large token touches it with any of its cells', () => {
    expect(
      touchesEdge(map, mover(0, 0, 2), { axis: 'horizontal', index: horizontalIndex(6, 1, 2) }),
    ).toBe(true);
    expect(
      touchesEdge(map, mover(0, 0, 2), { axis: 'horizontal', index: horizontalIndex(6, 1, 3) }),
    ).toBe(false);
  });

  test('tells the x of a cell from its y', () => {
    expect(touchesEdge(map, mover(1, 2), { axis: 'vertical', index: verticalIndex(6, 2, 1) })).toBe(
      false,
    );
    expect(
      touchesEdge(map, mover(2, 1), { axis: 'horizontal', index: horizontalIndex(6, 1, 2) }),
    ).toBe(false);
  });
});

describe('workDoor', () => {
  const door = (state: 'closed' | 'open' | 'locked'): Edge => ({ kind: 'door', state });

  test.each([
    ['closed', 'open', 'open', true],
    ['open', 'open', 'open', false],
    ['open', 'close', 'closed', true],
    ['closed', 'close', 'closed', false],
  ] as const)('a %s door asked to %s ends %s (changed: %s)', (state, action, end, changed) => {
    expect(workDoor(door(state), action)).toEqual({ ok: true, edge: door(end), changed });
  });

  test('a locked door does not move for either action', () => {
    expect(workDoor(door('locked'), 'open')).toEqual({ ok: false, reason: 'locked' });
    expect(workDoor(door('locked'), 'close')).toEqual({ ok: false, reason: 'locked' });
  });

  test.each<Edge>([
    { kind: 'none' },
    { kind: 'wall' },
    { kind: 'window' },
    { kind: 'secretDoor', state: 'closed' },
    { kind: 'secretDoor', state: 'open' },
    { kind: 'secretDoor', state: 'locked' },
  ])('%j is no door', (edge) => {
    expect(workDoor(edge, 'open')).toEqual({ ok: false, reason: 'not_a_door' });
    expect(workDoor(edge, 'close')).toEqual({ ok: false, reason: 'not_a_door' });
  });

  describe('revealing a secret door', () => {
    const secret = (state: 'closed' | 'open' | 'locked'): Edge => ({ kind: 'secretDoor', state });

    test.each([
      ['closed', 'reveal', 'closed'],
      ['open', 'reveal', 'open'],
      ['locked', 'reveal', 'locked'],
      ['closed', 'reveal_open', 'open'],
      ['open', 'reveal_open', 'open'],
      ['locked', 'reveal_open', 'locked'],
    ] as const)('a %s secret door asked to %s becomes a %s door', (state, action, end) => {
      expect(workDoor(secret(state), action)).toEqual({ ok: true, edge: door(end), changed: true });
    });

    test.each<Edge>([
      { kind: 'none' },
      { kind: 'wall' },
      { kind: 'window' },
      { kind: 'door', state: 'closed' },
    ])('%j is no secret door', (edge) => {
      expect(workDoor(edge, 'reveal')).toEqual({ ok: false, reason: 'not_secret' });
      expect(workDoor(edge, 'reveal_open')).toEqual({ ok: false, reason: 'not_secret' });
    });
  });
});
