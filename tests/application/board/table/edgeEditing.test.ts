import { describe, expect, test } from 'vitest';
import {
  backwardOf,
  edgeKey,
  forwardOf,
  stepsOf,
  stillAsLeft,
} from '../../../../src/application/board/table/edgeEditing';
import { withEdgeAt } from '../../../../src/domain/board/doors';
import type { Edge } from '../../../../src/domain/board/GridMap';
import { openMap } from '../../../domain/board/moveFixtures';

const wall: Edge = { kind: 'wall' };
const A = { axis: 'vertical', index: 3 } as const;
const B = { axis: 'horizontal', index: 3 } as const;
const map = withEdgeAt(openMap(6, 4), B, { kind: 'secretDoor', state: 'locked' });

describe('edgeKey', () => {
  test('tells an axis and an index apart from the same index on the other axis', () => {
    expect(edgeKey(A)).not.toBe(edgeKey({ axis: 'horizontal', index: 3 }));
    expect(edgeKey(A)).toBe(edgeKey({ axis: 'vertical', index: 3 }));
  });
});

describe('stepsOf', () => {
  test('gives each edge as it is and as it will be', () => {
    expect(stepsOf(map, [A, B], wall)).toStrictEqual([
      { edge: A, before: { kind: 'none' }, after: wall },
      { edge: B, before: { kind: 'secretDoor', state: 'locked' }, after: wall },
    ]);
  });

  test('names an edge once, however many times the stroke crossed it', () => {
    expect(stepsOf(map, [A, A, B, A], wall)).toHaveLength(2);
  });

  test('leaves out an edge that already is what it will be, state included', () => {
    expect(stepsOf(map, [B], { kind: 'secretDoor', state: 'locked' })).toStrictEqual([]);
    expect(stepsOf(map, [B], { kind: 'secretDoor', state: 'open' })).toHaveLength(1);
  });

  test('leaves out an edge that is not on the map, and keeps the ones that are', () => {
    expect(stepsOf(map, [{ axis: 'vertical', index: 99 }, A], wall)).toHaveLength(1);
    expect(stepsOf(map, [{ axis: 'vertical', index: 99 }], wall)).toStrictEqual([]);
  });
});

describe('forwardOf and backwardOf', () => {
  const steps = stepsOf(map, [A, B], wall);

  test('make the batch and give every edge back what it had', () => {
    expect(forwardOf(steps)).toStrictEqual([
      { edge: A, to: wall },
      { edge: B, to: wall },
    ]);
    expect(backwardOf(steps)).toStrictEqual([
      { edge: A, to: { kind: 'none' } },
      { edge: B, to: { kind: 'secretDoor', state: 'locked' } },
    ]);
  });
});

describe('stillAsLeft', () => {
  const steps = stepsOf(map, [A, B], wall);
  const done = withEdgeAt(withEdgeAt(map, A, wall), B, wall);

  test('is true while every edge is as the batch left it', () => {
    expect(stillAsLeft(done, steps)).toBe(true);
  });

  test('is false when any edge was changed afterwards, or the state of a door', () => {
    expect(stillAsLeft(map, steps)).toBe(false);
    expect(stillAsLeft(withEdgeAt(done, A, { kind: 'window' }), steps)).toBe(false);
    const door = stepsOf(map, [A], { kind: 'door', state: 'open' });
    expect(stillAsLeft(withEdgeAt(map, A, { kind: 'door', state: 'locked' }), door)).toBe(false);
  });

  test('is false for an edge that is no longer on the map', () => {
    expect(
      stillAsLeft(map, [{ edge: { axis: 'vertical', index: 99 }, before: wall, after: wall }]),
    ).toBe(false);
  });

  test('is true for an empty batch', () => {
    expect(stillAsLeft(map, [])).toBe(true);
  });
});
