import { describe, expect, test } from 'vitest';
import { edgeAt, withEdgeAt } from '../../../src/domain/board/doors';
import { horizontalIndex, verticalIndex } from '../../../src/domain/board/edges';
import type { Edge, GridMap } from '../../../src/domain/board/GridMap';
import { createDoorHandler } from '../../../src/server/board/doorHandler';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { BOARD, boardToken, T1, table, visionFor } from './boardFixtures';

// Ana stands at (1,1); the door is the edge between (1,1) and (2,1).
const DOOR = { axis: 'vertical', index: verticalIndex(8, 2, 1) } as const;
const FAR = { axis: 'vertical', index: verticalIndex(8, 5, 5) } as const;

const doorMap = (edge: Edge, extra: Partial<GridMap> = {}): GridMap => ({
  ...withEdge(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }, edge),
  ...extra,
});

function setup(map: GridMap) {
  const store = table({}, map);
  const handle = createDoorHandler({ store, roles: store, visionFor });
  const door = (user: string, action: string, edge: unknown = DOOR) =>
    handle(user, { boardId: BOARD, edge, action });
  return { store, door, handle };
}

describe('opening and closing a door', () => {
  test('a player beside it opens a closed door: the version moves and both maps hold it open', async () => {
    const { store, door } = setup(doorMap({ kind: 'door', state: 'closed' }));
    expect(await door('u1', 'open')).toStrictEqual({
      ok: true,
      version: 8,
      edge: DOOR,
      state: 'open',
    });
    expect(edgeAt(store.board.map, DOOR)).toStrictEqual({ kind: 'door', state: 'open' });
    expect(store.shown && edgeAt(store.shown, DOOR)).toStrictEqual({ kind: 'door', state: 'open' });
  });

  test('and closes an open one', async () => {
    const { store, door } = setup(doorMap({ kind: 'door', state: 'open' }));
    expect(await door('u1', 'close')).toStrictEqual({
      ok: true,
      version: 8,
      edge: DOOR,
      state: 'closed',
    });
    expect(edgeAt(store.board.map, DOOR)).toStrictEqual({ kind: 'door', state: 'closed' });
  });

  test('works from the other side of the door too', async () => {
    const store = table({}, doorMap({ kind: 'door', state: 'closed' }));
    store.board.tokens[0] = boardToken({ id: T1, x: 2, y: 1 });
    const handle = createDoorHandler({ store, roles: store, visionFor });
    expect(await handle('u1', { boardId: BOARD, edge: DOOR, action: 'open' })).toMatchObject({
      ok: true,
    });
  });

  test('a large token that covers a cell beside it is beside it', async () => {
    const store = table({}, doorMap({ kind: 'door', state: 'closed' }));
    store.board.tokens[0] = boardToken({ id: T1, x: 0, y: 0, size: 2, category: 'large' });
    const handle = createDoorHandler({ store, roles: store, visionFor });
    expect(await handle('u1', { boardId: BOARD, edge: DOOR, action: 'open' })).toMatchObject({
      ok: true,
    });
  });

  test('a door that is already as asked is not written and keeps the version', async () => {
    const { store, door } = setup(doorMap({ kind: 'door', state: 'open' }));
    expect(await door('u1', 'open')).toStrictEqual({
      ok: true,
      version: 7,
      edge: DOOR,
      state: 'open',
    });
    const closed = setup(doorMap({ kind: 'door', state: 'closed' }));
    expect(await closed.door('u1', 'close')).toStrictEqual({
      ok: true,
      version: 7,
      edge: DOOR,
      state: 'closed',
    });
    expect([store.saves, closed.store.saves]).toStrictEqual([0, 0]);
  });

  test('the game master works any door, from anywhere', async () => {
    const { store, door } = setup(doorMap({ kind: 'door', state: 'closed' }, {}));
    const far = withEdge(
      doorMap({ kind: 'none' }),
      { x: 5, y: 5 },
      { x: 6, y: 5 },
      { kind: 'door', state: 'closed' },
    );
    const second = setup(far);
    expect(await door('gm', 'open')).toMatchObject({ ok: true, state: 'open' });
    expect(
      await second.door('gm', 'open', { axis: 'vertical', index: verticalIndex(8, 6, 5) }),
    ).toMatchObject({ ok: true });
    expect(store.saves).toBe(1);
  });
});

describe('what the players are shown of the new map', () => {
  test('has no secret door and no zone, while the whole map keeps them', async () => {
    const secret: Edge = { kind: 'secretDoor', state: 'closed' };
    const map = withEdge(
      doorMap({ kind: 'door', state: 'closed' }),
      { x: 4, y: 4 },
      { x: 4, y: 5 },
      secret,
    );
    const { store, door } = setup({
      ...map,
      zones: [{ id: 'z', kind: 'trap', name: 'Dardos', dc: 12, skillId: null, cells: [3] }],
    });
    await door('u1', 'open');
    const secretAt = { axis: 'horizontal', index: horizontalIndex(8, 4, 5) } as const;
    expect(edgeAt(store.board.map, secretAt)).toStrictEqual(secret);
    expect(store.board.map.zones).toHaveLength(1);
    expect(store.shown && edgeAt(store.shown, secretAt)).toStrictEqual({ kind: 'wall' });
    expect(store.shown?.zones).toStrictEqual([]);
    expect(store.board.map.tokens).toStrictEqual([]);
    expect(store.shown?.tokens).toStrictEqual([]);
  });
});

describe('what it refuses', () => {
  test('a locked door, for either action', async () => {
    const { store, door } = setup(doorMap({ kind: 'door', state: 'locked' }));
    expect(await door('u1', 'open')).toStrictEqual({ ok: false, error: 'door_locked' });
    expect(await door('u1', 'close')).toStrictEqual({ ok: false, error: 'door_locked' });
    expect(await door('gm', 'open')).toStrictEqual({ ok: false, error: 'door_locked' });
    expect(store.saves).toBe(0);
  });

  test.each<[string, Edge]>([
    ['nothing', { kind: 'none' }],
    ['a wall', { kind: 'wall' }],
    ['a window', { kind: 'window' }],
    ['a secret door that is closed', { kind: 'secretDoor', state: 'closed' }],
    ['a secret door that is open', { kind: 'secretDoor', state: 'open' }],
    ['a secret door that is locked', { kind: 'secretDoor', state: 'locked' }],
  ])('%s is no door', async (_, edge) => {
    const { store, door } = setup(doorMap(edge));
    expect(await door('u1', 'open')).toStrictEqual({ ok: false, error: 'not_a_door' });
    expect(await door('gm', 'close')).toStrictEqual({ ok: false, error: 'not_a_door' });
    expect(store.saves).toBe(0);
  });

  test('a door that no token of theirs stands beside, whatever is there', async () => {
    const map = withEdge(
      doorMap({ kind: 'door', state: 'closed' }),
      { x: 5, y: 5 },
      { x: 6, y: 5 },
      { kind: 'secretDoor', state: 'closed' },
    );
    const { store, door } = setup(map);
    expect(await door('u1', 'open', FAR)).toStrictEqual({ ok: false, error: 'too_far_from_door' });
    expect(
      await door('u1', 'open', { axis: 'vertical', index: verticalIndex(8, 6, 5) }),
    ).toStrictEqual({
      ok: false,
      error: 'too_far_from_door',
    });
    expect(store.saves).toBe(0);
  });

  test('the token of someone else beside it does not count', async () => {
    const { door } = setup(doorMap({ kind: 'door', state: 'closed' }));
    expect(await door('u2', 'open')).toStrictEqual({ ok: false, error: 'too_far_from_door' });
  });

  test('an address that is not on the map', async () => {
    const { door } = setup(doorMap({ kind: 'door', state: 'closed' }));
    expect(await door('u1', 'open', { axis: 'vertical', index: 72 })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await door('gm', 'open', { axis: 'horizontal', index: -1 })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  test.each([
    ['null', null],
    ['an action that is not one', { boardId: BOARD, edge: DOOR, action: 'smash' }],
    ['an edge without an axis', { boardId: BOARD, edge: { index: 1 }, action: 'open' }],
  ])('a body with %s', async (_, body) => {
    const { handle } = setup(doorMap({ kind: 'door', state: 'closed' }));
    expect(await handle('u1', body)).toStrictEqual({ ok: false, error: 'invalid_request' });
  });

  test('a board that is unknown, or a person who is not in its campaign', async () => {
    const { handle, door } = setup(doorMap({ kind: 'door', state: 'closed' }));
    expect(await door('stranger', 'open')).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(
      await handle('u1', {
        boardId: 'b0000000-0000-4000-8000-0000000000ff',
        edge: DOOR,
        action: 'open',
      }),
    ).toStrictEqual({ ok: false, error: 'board_not_found' });
  });

  test('a write that loses the race, or fails', async () => {
    const { store, door } = setup(doorMap({ kind: 'door', state: 'closed' }));
    store.failNextWrite('stale');
    expect(await door('u1', 'open')).toStrictEqual({ ok: false, error: 'stale_version' });
    store.failNextWrite('not_found');
    expect(await door('u1', 'open')).toStrictEqual({ ok: false, error: 'board_not_found' });
    store.failNextWrite('unavailable');
    expect(await door('u1', 'open')).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(store.saves).toBe(0);
  });
});

describe('sight after a door', () => {
  const FOE_BEHIND = 'a0000000-0000-4000-8000-0000000000b1';

  /** A corridor of 8 cells: Ana at the first, carrying a torch for three cells, and the door after it. */
  function corridorSetup(state: 'open' | 'closed', foeSeen: boolean) {
    const map: GridMap = {
      ...withEdge(openMap(8, 1), { x: 1, y: 0 }, { x: 2, y: 0 }, { kind: 'door', state }),
      lights: [
        {
          id: 'torch',
          x: 0,
          y: 0,
          brightFeet: 15,
          dimFeet: 0,
          color: '#ffffff',
          flicker: 'none',
          tokenId: T1,
        },
      ],
    };
    const store = table(
      {
        tokens: [
          boardToken({ id: T1, ownerId: 'u1', x: 1, y: 0 }),
          boardToken({
            id: FOE_BEHIND,
            side: 'foe',
            ownerId: null,
            x: 3,
            y: 0,
            visibleToParty: foeSeen,
          }),
        ],
      },
      map,
    );
    const handle = createDoorHandler({ store, roles: store, visionFor });
    return {
      store,
      act: (action: string, edge: unknown = { axis: 'vertical', index: verticalIndex(8, 2, 0) }) =>
        handle('u1', { boardId: BOARD, edge, action }),
    };
  }

  test('opening a door shows what is behind it and explores it', async () => {
    const { store, act } = corridorSetup('closed', false);
    await act('open');
    expect(store.board.tokens[1]?.visibleToParty).toBe(true);
    expect(Array.from(store.fog.bits)).toStrictEqual([0b00011111]);
  });

  test('closing it hides what is behind, but the memory of the cells stays', async () => {
    const { store, act } = corridorSetup('open', true);
    store.fog = { ...store.fog, bits: Uint8Array.of(0b00011111) };
    await act('close');
    expect(store.board.tokens[1]?.visibleToParty).toBe(false);
    expect(Array.from(store.fog.bits)).toStrictEqual([0b00011111]);
  });

  test('a door that changes nothing records nothing', async () => {
    const { store, act } = corridorSetup('open', false);
    await act('open');
    expect(store.board.tokens[1]?.visibleToParty).toBe(false);
    expect(Array.from(store.fog.bits)).toStrictEqual([0]);
  });

  test('finding a secret door and opening it shows what is behind it, and only finding it does not', async () => {
    for (const [action, seen] of [
      ['reveal_open', true],
      ['reveal', false],
    ] as const) {
      const { store } = corridorSetup('closed', false);
      const edge = { axis: 'vertical', index: verticalIndex(8, 2, 0) } as const;
      store.board.map = withEdgeAt(store.board.map, edge, { kind: 'secretDoor', state: 'closed' });
      const handle = createDoorHandler({ store, roles: store, visionFor });
      await handle('gm', { boardId: BOARD, edge, action });
      expect(store.board.tokens[1]?.visibleToParty).toBe(seen);
    }
  });

  test('a profile the server does not know cannot be played', async () => {
    const store = table({ profileId: 'unknown' }, doorMap({ kind: 'door', state: 'closed' }));
    const handle = createDoorHandler({ store, roles: store, visionFor });
    expect(await handle('u1', { boardId: BOARD, edge: DOOR, action: 'open' })).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    expect(store.saves).toBe(0);
  });
});

describe('a board that is not the active one', () => {
  const idle = () => {
    const store = table({ active: false }, doorMap({ kind: 'door', state: 'closed' }));
    const handle = createDoorHandler({ store, roles: store, visionFor });
    return (user: string) => handle(user, { boardId: BOARD, edge: DOOR, action: 'open' });
  };

  test('a player cannot work its doors, and is told it is not there', async () => {
    expect(await idle()('u1')).toStrictEqual({ ok: false, error: 'board_not_found' });
  });

  test('the game master can', async () => {
    expect(await idle()('gm')).toMatchObject({ ok: true });
  });
});

describe('finding a secret door', () => {
  const secret = (state: 'closed' | 'open' | 'locked'): Edge => ({ kind: 'secretDoor', state });

  test('the game master makes it a plain door that keeps its state, for the players too', async () => {
    const { store, door } = setup(doorMap(secret('closed')));
    expect(await door('gm', 'reveal')).toStrictEqual({
      ok: true,
      version: 8,
      edge: DOOR,
      state: 'closed',
    });
    expect(edgeAt(store.board.map, DOOR)).toStrictEqual({ kind: 'door', state: 'closed' });
    expect(store.shown && edgeAt(store.shown, DOOR)).toStrictEqual({
      kind: 'door',
      state: 'closed',
    });
  });

  test('from anywhere, with no token beside it', async () => {
    const far = withEdge(openMap(8, 8), { x: 5, y: 5 }, { x: 6, y: 5 }, secret('closed'));
    const { store, door } = setup(far);
    const edge = { axis: 'vertical', index: verticalIndex(8, 6, 5) } as const;
    expect(await door('gm', 'reveal', edge)).toMatchObject({ ok: true, state: 'closed' });
    expect(edgeAt(store.board.map, edge)).toStrictEqual({ kind: 'door', state: 'closed' });
  });

  test('and opens it when asked, which lets the party see through', async () => {
    const { store, door } = setup(doorMap(secret('closed')));
    expect(await door('gm', 'reveal_open')).toMatchObject({ ok: true, state: 'open' });
    expect(edgeAt(store.board.map, DOOR)).toStrictEqual({ kind: 'door', state: 'open' });
    expect(store.shown && edgeAt(store.shown, DOOR)).toStrictEqual({ kind: 'door', state: 'open' });
  });

  test('a locked one is found and stays locked, whatever was asked', async () => {
    for (const action of ['reveal', 'reveal_open']) {
      const { store, door } = setup(doorMap(secret('locked')));
      expect(await door('gm', action)).toMatchObject({ ok: true, state: 'locked' });
      expect(edgeAt(store.board.map, DOOR)).toStrictEqual({ kind: 'door', state: 'locked' });
    }
  });

  test('a player is refused, beside it or not, and the board is not touched', async () => {
    const { store, door } = setup(doorMap(secret('closed')));
    expect(await door('u1', 'reveal')).toStrictEqual({ ok: false, error: 'forbidden' });
    expect(await door('u1', 'reveal_open', FAR)).toStrictEqual({ ok: false, error: 'forbidden' });
    expect(store.saves).toBe(0);
    expect(edgeAt(store.board.map, DOOR)).toStrictEqual(secret('closed'));
  });

  test('what is not a secret door is refused as such', async () => {
    for (const edge of [{ kind: 'door', state: 'closed' }, { kind: 'wall' }] as Edge[]) {
      const { store, door } = setup(doorMap(edge));
      expect(await door('gm', 'reveal')).toStrictEqual({ ok: false, error: 'not_a_secret_door' });
      expect(store.saves).toBe(0);
    }
  });
});
