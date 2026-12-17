import { describe, expect, test } from 'vitest';
import { applyEdgeChanges } from '../../../src/domain/board/edgeChanges';
import { openMap } from './moveFixtures';

const map = openMap(6, 4);
const at = (axis: 'horizontal' | 'vertical', index: number) => ({ axis, index });

describe('applyEdgeChanges', () => {
  test('puts each edge where it is asked and leaves the rest and the original alone', () => {
    const before = structuredClone(map);
    const result = applyEdgeChanges(map, [
      { edge: at('horizontal', 7), to: { kind: 'wall' } },
      { edge: at('vertical', 9), to: { kind: 'secretDoor', state: 'locked' } },
    ]);
    expect(result?.changed).toBe(2);
    expect(result?.map.edges.horizontal[7]).toStrictEqual({ kind: 'wall' });
    expect(result?.map.edges.vertical[9]).toStrictEqual({ kind: 'secretDoor', state: 'locked' });
    expect(result?.map.edges.horizontal.filter((edge) => edge.kind !== 'none')).toHaveLength(1);
    expect(result?.map.edges.vertical.filter((edge) => edge.kind !== 'none')).toHaveLength(1);
    expect(result?.map.width).toBe(6);
    expect(map).toStrictEqual(before);
  });

  test('does not count an edge that is already as asked, state included', () => {
    const set = applyEdgeChanges(map, [
      { edge: at('vertical', 3), to: { kind: 'door', state: 'open' } },
    ]);
    const again = applyEdgeChanges(set?.map ?? map, [
      { edge: at('vertical', 3), to: { kind: 'door', state: 'open' } },
      { edge: at('vertical', 4), to: { kind: 'none' } },
    ]);
    expect(again?.changed).toBe(0);
    const closed = applyEdgeChanges(set?.map ?? map, [
      { edge: at('vertical', 3), to: { kind: 'door', state: 'closed' } },
    ]);
    expect(closed?.changed).toBe(1);
  });

  test('is null when any edge is off the map, even after good ones', () => {
    expect(
      applyEdgeChanges(map, [
        { edge: at('horizontal', 29), to: { kind: 'wall' } },
        { edge: at('horizontal', 30), to: { kind: 'wall' } },
      ]),
    ).toBeNull();
    expect(applyEdgeChanges(map, [{ edge: at('vertical', 28), to: { kind: 'wall' } }])).toBeNull();
    expect(applyEdgeChanges(map, [{ edge: at('vertical', -1), to: { kind: 'wall' } }])).toBeNull();
  });

  test('takes an edge away with none', () => {
    const walled = applyEdgeChanges(map, [{ edge: at('vertical', 3), to: { kind: 'wall' } }]);
    const cleared = applyEdgeChanges(walled?.map ?? map, [
      { edge: at('vertical', 3), to: { kind: 'none' } },
    ]);
    expect(cleared?.map.edges.vertical[3]).toStrictEqual({ kind: 'none' });
  });
});
