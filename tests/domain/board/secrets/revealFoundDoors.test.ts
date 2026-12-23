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
});
