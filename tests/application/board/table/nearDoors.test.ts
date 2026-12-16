import { describe, expect, test } from 'vitest';
import type { ViewAnswer } from '../../../../src/application/board/BoardGateway';
import {
  chooseDoor,
  type NearDoor,
  nearDoors,
  toggleAction,
} from '../../../../src/application/board/table/nearDoors';
import { horizontalIndex, verticalIndex } from '../../../../src/domain/board/edges';
import { openMap, withEdge } from '../../../domain/board/moveFixtures';
import { boardToken } from '../../../server/board/boardFixtures';

const door = { kind: 'door', state: 'closed' } as const;

function viewOf(map = openMap(6, 6)): ViewAnswer {
  return {
    version: 1,
    viewer: 'party',
    map,
    fog: { explored: [] } as never,
    tokens: [],
    viewers: [],
  };
}

describe('the doors a token stands against', () => {
  test('finds a door on each of the four sides, with its side and state', () => {
    let map = openMap(6, 6);
    map = withEdge(map, { x: 2, y: 1 }, { x: 2, y: 2 }, { kind: 'door', state: 'open' });
    map = withEdge(map, { x: 2, y: 2 }, { x: 2, y: 3 }, door);
    map = withEdge(map, { x: 1, y: 2 }, { x: 2, y: 2 }, { kind: 'door', state: 'locked' });
    map = withEdge(map, { x: 2, y: 2 }, { x: 3, y: 2 }, door);
    const found = nearDoors(viewOf(map), boardToken({ x: 2, y: 2 }));
    expect(found).toStrictEqual([
      {
        edge: { axis: 'horizontal', index: horizontalIndex(6, 2, 2) },
        state: 'open',
        side: 'up',
        secret: false,
      },
      {
        edge: { axis: 'horizontal', index: horizontalIndex(6, 2, 3) },
        state: 'closed',
        side: 'down',
        secret: false,
      },
      {
        edge: { axis: 'vertical', index: verticalIndex(6, 2, 2) },
        state: 'locked',
        side: 'left',
        secret: false,
      },
      {
        edge: { axis: 'vertical', index: verticalIndex(6, 3, 2) },
        state: 'closed',
        side: 'right',
        secret: false,
      },
    ]);
  });

  test('leaves out walls, secret doors and doors that are not touched', () => {
    let map = openMap(6, 6);
    map = withEdge(map, { x: 2, y: 1 }, { x: 2, y: 2 }, { kind: 'wall' });
    map = withEdge(map, { x: 1, y: 2 }, { x: 2, y: 2 }, { kind: 'secretDoor', state: 'closed' });
    map = withEdge(map, { x: 4, y: 4 }, { x: 4, y: 5 }, door);
    expect(nearDoors(viewOf(map), boardToken({ x: 2, y: 2 }))).toStrictEqual([]);
  });

  test('finds a secret door only when asked to, and says it is one', () => {
    let map = withEdge(
      openMap(6, 6),
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      {
        kind: 'secretDoor',
        state: 'locked',
      },
    );
    map = withEdge(map, { x: 2, y: 2 }, { x: 3, y: 2 }, door);
    const token = boardToken({ x: 2, y: 2 });
    expect(nearDoors(viewOf(map), token, true)).toStrictEqual([
      {
        edge: { axis: 'vertical', index: verticalIndex(6, 2, 2) },
        state: 'locked',
        side: 'left',
        secret: true,
      },
      {
        edge: { axis: 'vertical', index: verticalIndex(6, 3, 2) },
        state: 'closed',
        side: 'right',
        secret: false,
      },
    ]);
    expect(nearDoors(viewOf(map), token, false)).toHaveLength(1);
    expect(nearDoors(viewOf(map), token)).toHaveLength(1);
  });

  test('a secret door that is not touched is left out even for the game master', () => {
    const map = withEdge(
      openMap(6, 6),
      { x: 4, y: 4 },
      { x: 4, y: 5 },
      {
        kind: 'secretDoor',
        state: 'closed',
      },
    );
    expect(nearDoors(viewOf(map), boardToken({ x: 2, y: 2 }), true)).toStrictEqual([]);
  });

  test('a big token touches the doors along all its sides', () => {
    const map = withEdge(openMap(6, 6), { x: 3, y: 1 }, { x: 3, y: 2 }, door);
    const found = nearDoors(viewOf(map), boardToken({ x: 2, y: 2, size: 2, category: 'large' }));
    expect(found.map((one) => one.side)).toStrictEqual(['up']);
    const beyond = withEdge(openMap(6, 6), { x: 3, y: 3 }, { x: 4, y: 3 }, door);
    const right = nearDoors(viewOf(beyond), boardToken({ x: 2, y: 2, size: 2, category: 'large' }));
    expect(right.map((one) => one.side)).toStrictEqual(['right']);
    const under = withEdge(openMap(6, 6), { x: 2, y: 3 }, { x: 2, y: 4 }, door);
    const down = nearDoors(viewOf(under), boardToken({ x: 2, y: 2, size: 2, category: 'large' }));
    expect(down.map((one) => one.side)).toStrictEqual(['down']);
  });
});

describe('choosing a door', () => {
  const up: NearDoor = {
    edge: { axis: 'horizontal', index: 1 },
    state: 'closed',
    side: 'up',
    secret: false,
  };
  const left: NearDoor = {
    edge: { axis: 'vertical', index: 2 },
    state: 'open',
    side: 'left',
    secret: false,
  };

  test('with no door there is nothing to work', () => {
    expect(chooseDoor([], 'up')).toStrictEqual({ ok: false, reason: 'none' });
  });

  test('the only door is the one, whichever way the token faced', () => {
    expect(chooseDoor([up], null)).toStrictEqual({ ok: true, door: up });
    expect(chooseDoor([up], 'down')).toStrictEqual({ ok: true, door: up });
  });

  test('among several, the one on the side of the last arrow', () => {
    expect(chooseDoor([up, left], 'left')).toStrictEqual({ ok: true, door: left });
    expect(chooseDoor([up, left], 'up')).toStrictEqual({ ok: true, door: up });
  });

  test('among several with no side that fits, it asks which', () => {
    expect(chooseDoor([up, left], 'right')).toStrictEqual({ ok: false, reason: 'which' });
    expect(chooseDoor([up, left], null)).toStrictEqual({ ok: false, reason: 'which' });
  });
});

describe('what a touch asks of a door', () => {
  test('an open door closes and the rest open', () => {
    expect(toggleAction('open')).toBe('close');
    expect(toggleAction('closed')).toBe('open');
    expect(toggleAction('locked')).toBe('open');
  });
});
