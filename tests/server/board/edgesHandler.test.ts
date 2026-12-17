import { describe, expect, test } from 'vitest';
import { edgeAt, withEdgeAt } from '../../../src/domain/board/doors';
import { horizontalIndex, verticalIndex } from '../../../src/domain/board/edges';
import type { Edge, GridMap } from '../../../src/domain/board/GridMap';
import { createEdgesHandler } from '../../../src/server/board/edgesHandler';
import { openMap } from '../../domain/board/moveFixtures';
import { BOARD, boardToken, T1, table, visionFor, walledAcross } from './boardFixtures';

const A = { axis: 'vertical', index: verticalIndex(8, 3, 2) } as const;
const B = { axis: 'horizontal', index: horizontalIndex(8, 5, 5) } as const;

const wall: Edge = { kind: 'wall' };
const ask = (edges: unknown, version = 7) => ({ boardId: BOARD, version, edges });
const change = (edge: object, kind: string, state?: string) => ({
  edge,
  kind,
  ...(state ? { state } : {}),
});

function setup(map?: GridMap, overrides = {}) {
  const store = table(overrides, map);
  const handle = createEdgesHandler({ store, roles: store, visionFor });
  return { store, handle };
}

describe('changing edges', () => {
  test('the game master puts walls, a window and doors: all are stored and the version moves once', async () => {
    const { store, handle } = setup();
    const reply = await handle(
      'gm',
      ask([
        change(A, 'wall'),
        change(B, 'door', 'locked'),
        change({ axis: 'vertical', index: 0 }, 'window'),
      ]),
    );
    expect(reply).toStrictEqual({ ok: true, version: 8, changed: 3 });
    expect(edgeAt(store.board.map, A)).toStrictEqual(wall);
    expect(edgeAt(store.board.map, B)).toStrictEqual({ kind: 'door', state: 'locked' });
    expect(edgeAt(store.board.map, { axis: 'vertical', index: 0 })).toStrictEqual({
      kind: 'window',
    });
    expect(store.saves).toBe(1);
  });

  test('takes a wall away with none', async () => {
    const { store, handle } = setup(withEdgeAt(openMap(8, 8), A, wall));
    expect(await handle('gm', ask([change(A, 'none')]))).toStrictEqual({
      ok: true,
      version: 8,
      changed: 1,
    });
    expect(edgeAt(store.board.map, A)).toStrictEqual({ kind: 'none' });
  });

  test('a secret door is kept for the game master and shown to the players as a wall', async () => {
    const { store, handle } = setup();
    await handle('gm', ask([change(A, 'secretDoor', 'open'), change(B, 'door', 'open')]));
    expect(edgeAt(store.board.map, A)).toStrictEqual({ kind: 'secretDoor', state: 'open' });
    expect(store.shown && edgeAt(store.shown, A)).toStrictEqual(wall);
    expect(store.shown && edgeAt(store.shown, B)).toStrictEqual({ kind: 'door', state: 'open' });
  });

  test('what players are shown has no zone, light or token, as after a door', async () => {
    const map: GridMap = {
      ...openMap(8, 8),
      zones: [{ id: 'z', kind: 'trap', name: 'Dardos', dc: 12, skillId: null, cells: [3] }],
    };
    const { store, handle } = setup(map);
    await handle('gm', ask([change(A, 'wall')]));
    expect(store.board.map.zones).toHaveLength(1);
    expect(store.shown?.zones).toStrictEqual([]);
    expect(store.shown?.tokens).toStrictEqual([]);
  });

  test('edges already as asked change nothing: the version stays and nothing is written', async () => {
    const { store, handle } = setup(withEdgeAt(openMap(8, 8), A, wall));
    expect(await handle('gm', ask([change(A, 'wall'), change(B, 'none')]))).toStrictEqual({
      ok: true,
      version: 7,
      changed: 0,
    });
    expect(store.saves).toBe(0);
  });

  test('only the edges that differ are counted', async () => {
    const { handle } = setup(withEdgeAt(openMap(8, 8), A, wall));
    expect(await handle('gm', ask([change(A, 'wall'), change(B, 'wall')]))).toMatchObject({
      changed: 1,
    });
  });

  test('a door that is only in another state is a change', async () => {
    const { handle } = setup(withEdgeAt(openMap(8, 8), A, { kind: 'door', state: 'closed' }));
    expect(await handle('gm', ask([change(A, 'door', 'open')]))).toMatchObject({ changed: 1 });
  });

  test('the border of the map may hold an edge, as the editor lets it', async () => {
    const { store, handle } = setup();
    const top = { axis: 'horizontal', index: 0 } as const;
    const bottom = { axis: 'horizontal', index: horizontalIndex(8, 7, 8) } as const;
    expect(await handle('gm', ask([change(top, 'wall'), change(bottom, 'wall')]))).toMatchObject({
      ok: true,
      changed: 2,
    });
    expect(edgeAt(store.board.map, bottom)).toStrictEqual(wall);
  });
});

describe('what it refuses', () => {
  test('an edge off the map refuses the whole batch', async () => {
    const { store, handle } = setup();
    const off = { axis: 'vertical', index: 72 } as const;
    expect(await handle('gm', ask([change(A, 'wall'), change(off, 'wall')]))).toStrictEqual({
      ok: false,
      error: 'out_of_bounds',
    });
    expect(await handle('gm', ask([change({ axis: 'horizontal', index: -1 }, 'wall')]))).toEqual({
      ok: false,
      error: 'out_of_bounds',
    });
    expect(store.saves).toBe(0);
    expect(edgeAt(store.board.map, A)).toStrictEqual({ kind: 'none' });
  });

  test('a player, even on the active board, is told the board is not there', async () => {
    const { store, handle } = setup();
    expect(await handle('u1', ask([change(A, 'wall')]))).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
    expect(store.saves).toBe(0);
  });

  test('a person who is not in the campaign, and a board that is unknown', async () => {
    const { handle } = setup();
    expect(await handle('stranger', ask([change(A, 'wall')]))).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
    expect(
      await handle('gm', {
        boardId: 'b0000000-0000-4000-8000-0000000000ff',
        version: 7,
        edges: [change(A, 'wall')],
      }),
    ).toStrictEqual({ ok: false, error: 'board_not_found' });
  });

  test('a version other than the board has is stale, one more and one less alike', async () => {
    const { store, handle } = setup();
    expect(await handle('gm', ask([change(A, 'wall')], 6))).toStrictEqual({
      ok: false,
      error: 'stale_version',
    });
    expect(await handle('gm', ask([change(A, 'wall')], 8))).toStrictEqual({
      ok: false,
      error: 'stale_version',
    });
    expect(store.saves).toBe(0);
  });

  test.each([
    ['null', null],
    ['no edges', { boardId: BOARD, version: 7 }],
    ['a kind that is not one', ask([change(A, 'pit')])],
  ])('a body with %s', async (_, body) => {
    const { handle } = setup();
    expect(await handle('gm', body)).toStrictEqual({ ok: false, error: 'invalid_request' });
  });

  test('a write that loses the race, or fails', async () => {
    const { store, handle } = setup();
    store.failNextWrite('stale');
    expect(await handle('gm', ask([change(A, 'wall')]))).toStrictEqual({
      ok: false,
      error: 'stale_version',
    });
    store.failNextWrite('not_found');
    expect(await handle('gm', ask([change(A, 'wall')]))).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
    store.failNextWrite('unavailable');
    expect(await handle('gm', ask([change(A, 'wall')]))).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    expect(store.saves).toBe(0);
  });

  test('a profile the server does not know cannot be edited', async () => {
    const { store, handle } = setup(undefined, { profileId: 'unknown' });
    expect(await handle('gm', ask([change(A, 'wall')]))).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    expect(store.saves).toBe(0);
  });
});

describe('a board that is not the active one', () => {
  test('the game master edits it too', async () => {
    const { handle } = setup(undefined, { active: false });
    expect(await handle('gm', ask([change(A, 'wall')]))).toMatchObject({ ok: true });
  });
});

describe('sight after the edges change', () => {
  const FOE_BEHIND = 'a0000000-0000-4000-8000-0000000000b1';

  test('taking a wall away shows what was behind it and explores it, and the memory stays when a wall goes back up', async () => {
    const map = walledAcross();
    const store = table(
      {
        tokens: [
          boardToken({ id: T1, ownerId: 'u1', x: 4, y: 2, darkvisionFeet: 60 }),
          boardToken({
            id: FOE_BEHIND,
            side: 'foe',
            ownerId: null,
            x: 4,
            y: 4,
            visibleToParty: false,
          }),
        ],
      },
      map,
    );
    const handle = createEdgesHandler({ store, roles: store, visionFor });
    const gap = { axis: 'horizontal', index: horizontalIndex(8, 4, 3) } as const;
    expect(store.board.tokens[1]?.visibleToParty).toBe(false);
    await handle('gm', ask([change(gap, 'none')]));
    expect(store.board.tokens[1]?.visibleToParty).toBe(true);
    const explored = Array.from(store.fog.bits);
    expect(explored.some((byte) => byte !== 0)).toBe(true);
    await handle('gm', ask([change(gap, 'wall')], 8));
    expect(store.board.tokens[1]?.visibleToParty).toBe(false);
    expect(Array.from(store.fog.bits)).toStrictEqual(explored);
  });
});
