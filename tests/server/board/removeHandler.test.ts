import { describe, expect, test } from 'vitest';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { createRemoveHandler } from '../../../src/server/board/removeHandler';
import { openMap } from '../../domain/board/moveFixtures';
import {
  BOARD,
  boardToken,
  FOE,
  HIDDEN_FOE,
  T1,
  T2,
  table,
  visionFor,
  walledAcross,
} from './boardFixtures';

function setup(deps: { store?: ReturnType<typeof table>; visionFor?: typeof visionFor } = {}) {
  const store = deps.store ?? table();
  const handle = createRemoveHandler({
    store,
    roles: store,
    visionFor: deps.visionFor ?? visionFor,
  });
  const remove = (user: string, tokenId = FOE, version = 7) =>
    handle(user, { boardId: BOARD, tokenId, version });
  return { store, handle, remove };
}

const light = (id: string, tokenId: string | null) => ({
  id,
  x: 1,
  y: 1,
  brightFeet: 10,
  dimFeet: 10,
  color: '#ffffff',
  flicker: 'none' as const,
  tokenId,
});

describe('removing a token', () => {
  test('the game master takes it off: the version moves and the answer holds the rest, hidden ones included', async () => {
    const { store, remove } = setup();
    const reply = await remove('gm', FOE);
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(reply.ok && reply.tokens.map((token) => token.id)).toStrictEqual([T1, T2, HIDDEN_FOE]);
    expect(store.board.tokens.map((token) => token.id)).toStrictEqual([T1, T2, HIDDEN_FOE]);
    expect(store.board.version).toBe(8);
  });

  test('a hidden token goes too', async () => {
    const { store, remove } = setup();
    expect(await remove('gm', HIDDEN_FOE)).toMatchObject({ ok: true, version: 8 });
    expect(store.board.tokens.map((token) => token.id)).toStrictEqual([T1, T2, FOE]);
  });

  test('a token that carried a light takes it away: the other lights stay and the map is saved with the change', async () => {
    const map: GridMap = {
      ...openMap(8, 8),
      fog: false,
      lights: [light('l1', null), light('l2', FOE), light('l3', T1)],
    };
    const { store, remove } = setup({ store: table({}, map) });
    expect(await remove('gm', FOE)).toMatchObject({ ok: true });
    expect(store.board.map.lights.map((each) => each.id)).toStrictEqual(['l1', 'l3']);
  });

  test('a token that carried none leaves the map as it was', async () => {
    const map: GridMap = { ...openMap(8, 8), fog: false, lights: [light('l1', null)] };
    const { store, remove } = setup({ store: table({}, map) });
    const before = store.board.map;
    await remove('gm', FOE);
    expect(store.board.map).toBe(before);
    expect(store.board.map).toStrictEqual(map);
  });

  test('the party sees what it sees without the token: a foe it saw through it is no longer seen', async () => {
    const watcher = boardToken({ id: T2, ownerId: 'u2', x: 4, y: 4, label: 'Bran' });
    const foe = boardToken({
      id: FOE,
      side: 'foe',
      ownerId: null,
      x: 4,
      y: 5,
      label: 'Orco',
      visibleToParty: true,
    });
    const { store, remove } = setup({
      store: table({ tokens: [boardToken({ id: T1, x: 1, y: 1 }), watcher, foe] }, walledAcross()),
    });
    const reply = await remove('gm', T2);
    expect(reply.ok && reply.tokens.find((token) => token.id === FOE)?.visibleToParty).toBe(false);
    expect(store.board.tokens.find((token) => token.id === FOE)?.visibleToParty).toBe(false);
  });

  test('a player, or a stranger, is told the board is not there and nothing is written', async () => {
    const { store, remove } = setup();
    for (const user of ['u1', 'stranger']) {
      expect(await remove(user)).toStrictEqual({ ok: false, error: 'board_not_found' });
    }
    expect(store.tokenWrites).toBe(0);
  });

  test('a board that is not there is not found', async () => {
    const { handle } = setup();
    expect(
      await handle('gm', {
        boardId: 'b0000000-0000-4000-8000-0000000000aa',
        tokenId: FOE,
        version: 7,
      }),
    ).toStrictEqual({ ok: false, error: 'board_not_found' });
  });

  test('a version other than the board is at is refused', async () => {
    const { store, remove } = setup();
    expect(await remove('gm', FOE, 6)).toStrictEqual({ ok: false, error: 'stale_version' });
    expect(store.tokenWrites).toBe(0);
  });

  test('a token that is not on the board is not found', async () => {
    const { store, remove } = setup();
    expect(await remove('gm', 'a0000000-0000-4000-8000-0000000000aa')).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
    expect(store.tokenWrites).toBe(0);
  });

  test('a request that is not well formed is an invalid request', async () => {
    const { handle } = setup();
    expect(await handle('gm', { boardId: BOARD, version: 7 })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  test('a profile the server does not know is unavailable', async () => {
    const { store, remove } = setup({ visionFor: () => null });
    expect(await remove('gm')).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(store.tokenWrites).toBe(0);
  });

  test.each([
    ['stale', 'stale_version'],
    ['not_found', 'token_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a store that fails with %s answers %s', async (failure, error) => {
    const { store, remove } = setup();
    store.failNextWrite(failure);
    expect(await remove('gm')).toStrictEqual({ ok: false, error });
  });
});
