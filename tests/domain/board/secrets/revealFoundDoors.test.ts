import { describe, expect, test } from 'vitest';
import { edgeAt } from '../../../../src/domain/board/doors';
import { horizontalIndex, verticalIndex } from '../../../../src/domain/board/edges';
import type { Edge, GridMap, Zone } from '../../../../src/domain/board/GridMap';
import type { ZoneNotice } from '../../../../src/domain/board/secrets/noticeAlong';
import { revealFoundDoors } from '../../../../src/domain/board/secrets/revealFoundDoors';
import { openMap } from '../moveFixtures';

const W = 6;
const cell = (x: number, y: number) => y * W + x;

const zone = (id: string, cells: number[], kind: Zone['kind'] = 'secret'): Zone => ({
  id,
  kind,
  name: id,
  dc: 10,
  skillId: null,
  cells,
});

const notice = (zoneId: string, found = true): ZoneNotice => ({
  zoneId,
  score: found ? 12 : 8,
  dc: 10,
  found,
  at: { x: 0, y: 0 },
});

type Placed = { axis: 'horizontal' | 'vertical'; index: number; edge: Edge };

const mapWith = (zones: Zone[], doors: Placed[]): GridMap => {
  const base = openMap(W, 4);
  const edges = {
    horizontal: [...base.edges.horizontal],
    vertical: [...base.edges.vertical],
  };
  for (const { axis, index, edge } of doors) edges[axis][index] = edge;
  return { ...base, edges, zones };
};

const secret = (state: 'closed' | 'open' | 'locked' = 'closed'): Edge => ({
  kind: 'secretDoor',
  state,
});

const east = verticalIndex(W, 3, 1);
const west = verticalIndex(W, 2, 1);
const north = horizontalIndex(W, 2, 1);
const south = horizontalIndex(W, 2, 2);

describe('revealFoundDoors', () => {
  test('reveals a secret door on each of the four sides of a cell of the zone found', () => {
    const map = mapWith(
      [zone('a', [cell(2, 1)])],
      [
        { axis: 'vertical', index: east, edge: secret() },
        { axis: 'vertical', index: west, edge: secret() },
        { axis: 'horizontal', index: north, edge: secret() },
        { axis: 'horizontal', index: south, edge: secret() },
      ],
    );
    const revealed = revealFoundDoors(map, [notice('a')]) as GridMap;
    const closed = { kind: 'door', state: 'closed' };
    expect(edgeAt(revealed, { axis: 'vertical', index: east })).toStrictEqual(closed);
    expect(edgeAt(revealed, { axis: 'vertical', index: west })).toStrictEqual(closed);
    expect(edgeAt(revealed, { axis: 'horizontal', index: north })).toStrictEqual(closed);
    expect(edgeAt(revealed, { axis: 'horizontal', index: south })).toStrictEqual(closed);
    expect(map.edges.vertical[east]).toStrictEqual(secret());
  });

  test('keeps the state of the door: one that is open stays open and one that is locked stays locked', () => {
    const map = mapWith(
      [zone('a', [cell(2, 1)])],
      [
        { axis: 'vertical', index: east, edge: secret('open') },
        { axis: 'vertical', index: west, edge: secret('locked') },
      ],
    );
    const revealed = revealFoundDoors(map, [notice('a')]) as GridMap;
    expect(edgeAt(revealed, { axis: 'vertical', index: east })).toStrictEqual({
      kind: 'door',
      state: 'open',
    });
    expect(edgeAt(revealed, { axis: 'vertical', index: west })).toStrictEqual({
      kind: 'door',
      state: 'locked',
    });
  });

  test('touches nothing but secret doors: walls, doors and the map outside the zone stay as they were', () => {
    const farther = verticalIndex(W, 5, 3);
    const map = mapWith(
      [zone('a', [cell(2, 1)])],
      [
        { axis: 'vertical', index: east, edge: { kind: 'door', state: 'open' } },
        { axis: 'vertical', index: west, edge: { kind: 'wall' } },
        { axis: 'horizontal', index: north, edge: { kind: 'window' } },
        { axis: 'vertical', index: farther, edge: secret() },
      ],
    );
    expect(revealFoundDoors(map, [notice('a')])).toBeNull();
  });

  test('is null when the zone was not found, or is no secret, or is not in the list', () => {
    const doors: Placed[] = [{ axis: 'vertical', index: east, edge: secret() }];
    const cells = [cell(2, 1)];
    expect(revealFoundDoors(mapWith([zone('a', cells)], doors), [notice('a', false)])).toBeNull();
    expect(revealFoundDoors(mapWith([zone('a', cells, 'trap')], doors), [notice('a')])).toBeNull();
    expect(
      revealFoundDoors(mapWith([zone('a', cells, 'trigger')], doors), [notice('a')]),
    ).toBeNull();
    expect(revealFoundDoors(mapWith([zone('a', cells)], doors), [notice('b')])).toBeNull();
    expect(revealFoundDoors(mapWith([zone('a', cells)], doors), [])).toBeNull();
  });

  test('reveals only the doors of the zones that were found', () => {
    const map = mapWith(
      [zone('a', [cell(2, 1)]), zone('b', [cell(0, 3)])],
      [
        { axis: 'vertical', index: east, edge: secret() },
        { axis: 'vertical', index: verticalIndex(W, 1, 3), edge: secret() },
      ],
    );
    const revealed = revealFoundDoors(map, [notice('a'), notice('b', false)]) as GridMap;
    expect(edgeAt(revealed, { axis: 'vertical', index: east })?.kind).toBe('door');
    expect(edgeAt(revealed, { axis: 'vertical', index: verticalIndex(W, 1, 3) })?.kind).toBe(
      'secretDoor',
    );
  });

  test('reveals a door that two zones touch once, and a zone of several cells touches the doors of all of them', () => {
    const shared = verticalIndex(W, 3, 1);
    const map = mapWith(
      [zone('a', [cell(2, 1), cell(2, 2)]), zone('b', [cell(3, 1)])],
      [
        { axis: 'vertical', index: shared, edge: secret('open') },
        { axis: 'vertical', index: verticalIndex(W, 3, 2), edge: secret() },
      ],
    );
    const revealed = revealFoundDoors(map, [notice('a'), notice('b')]) as GridMap;
    expect(edgeAt(revealed, { axis: 'vertical', index: shared })).toStrictEqual({
      kind: 'door',
      state: 'open',
    });
    expect(edgeAt(revealed, { axis: 'vertical', index: verticalIndex(W, 3, 2) })).toStrictEqual({
      kind: 'door',
      state: 'closed',
    });
  });

  test('a zone on the border reaches the doors of the border and not those of the row beside it', () => {
    const map = mapWith(
      [zone('a', [cell(5, 0)])],
      [
        { axis: 'vertical', index: verticalIndex(W, 6, 0), edge: secret() },
        { axis: 'vertical', index: verticalIndex(W, 0, 1), edge: secret() },
        { axis: 'horizontal', index: horizontalIndex(W, 5, 0), edge: secret() },
      ],
    );
    const revealed = revealFoundDoors(map, [notice('a')]) as GridMap;
    expect(edgeAt(revealed, { axis: 'vertical', index: verticalIndex(W, 6, 0) })?.kind).toBe(
      'door',
    );
    expect(edgeAt(revealed, { axis: 'horizontal', index: horizontalIndex(W, 5, 0) })?.kind).toBe(
      'door',
    );
    expect(edgeAt(revealed, { axis: 'vertical', index: verticalIndex(W, 0, 1) })?.kind).toBe(
      'secretDoor',
    );
  });
});
