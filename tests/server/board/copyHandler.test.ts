import { describe, expect, test } from 'vitest';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import { createCopyHandler } from '../../../src/server/board/copyHandler';
import { tokensFor } from '../../../src/server/board/playerView';
import { createRemoveCopiesHandler } from '../../../src/server/board/removeCopiesHandler';
import { createRemoveHandler } from '../../../src/server/board/removeHandler';
import { observe } from '../../../src/server/board/sight';
import { openMap } from '../../domain/board/moveFixtures';
import { BOARD, boardToken, FOE, HIDDEN_FOE, T1, T2, table, visionFor } from './boardFixtures';

function setup(store = table()) {
  let made = 0;
  const copy = createCopyHandler({
    store,
    roles: store,
    visionFor,
    newId: () => `c0000000-0000-4000-8000-${String(++made).padStart(12, '0')}`,
  });
  const removeCopies = createRemoveCopiesHandler({ store, roles: store, visionFor });
  return {
    store,
    copy: (user: string, tokenId = T1, count = 2, version = store.board.version) =>
      copy(user, { boardId: BOARD, tokenId, count, version }),
    removeCopies: (user: string, tokenId?: string, version = store.board.version) =>
      removeCopies(user, { boardId: BOARD, version, ...(tokenId ? { tokenId } : {}) }),
  };
}

const COPY = 'c0000000-0000-4000-8000-000000000001';

describe('making copies of a token', () => {
  test('the game master gets as many copies as asked, next to the token, and the ids of them', async () => {
    const { store, copy } = setup();
    const reply = await copy('gm', T1, 2);
    expect(reply).toMatchObject({ ok: true, version: 8, tokenIds: [COPY, expect.any(String)] });
    const copies = store.board.tokens.filter((token) => token.copyOf !== null);
    expect(copies.map(({ x, y }) => ({ x, y }))).toStrictEqual([
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ]);
    expect(copies.every((token) => token.copyOf === T1)).toBe(true);
  });

  test('a copy reads as the token in everything a player is shown but the link', async () => {
    const { store, copy } = setup();
    await copy('gm', FOE, 1);
    const original = store.board.tokens.find((token) => token.id === FOE);
    const made = store.board.tokens.find((token) => token.copyOf === FOE);
    expect({ ...made, id: '', x: 0, y: 0, copyOf: null }).toStrictEqual({
      ...original,
      id: '',
      x: 0,
      y: 0,
      copyOf: null,
    });
  });

  test('a player is never told which is the copy, in the answer of the board or in what a view holds', async () => {
    const { store, copy } = setup();
    await copy('gm', FOE, 2);
    const { tokens } = observe(store.board.map, store.board.tokens, srdVision);
    const shown = tokensFor('player', tokens, null);
    expect(shown.filter((token) => token.label === 'Orco')).toHaveLength(3);
    expect(shown.every((token) => token.copyOf === null)).toBe(true);
    expect(JSON.stringify(shown)).not.toContain('copyOf":"');
    expect(tokensFor('gm', tokens, null).filter((token) => token.copyOf === FOE)).toHaveLength(2);
  });

  test('the copies of a token of the party look at nothing: the fog is cleared from the token alone', async () => {
    const store = table({}, { ...openMap(8, 8), fog: true });
    const { copy } = setup(store);
    await copy('gm', T1, 1);
    const copies = store.board.tokens.filter((token) => token.copyOf !== null);
    expect(copies).toHaveLength(1);
    const alone = observe(
      store.board.map,
      store.board.tokens.filter((token) => token.copyOf === null),
      srdVision,
    );
    expect(store.fog.bits).toStrictEqual(alone.sight.explored.bits);
  });

  test('a player, a stranger and a token that is not there get nothing', async () => {
    const { copy, store } = setup();
    store.setRole('p1', 'player');
    expect(await copy('p1')).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(await copy('nobody')).toMatchObject({ ok: false });
    expect(await copy('gm', 'a0000000-0000-4000-8000-0000000000ff')).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
    expect(store.board.tokens).toHaveLength(4);
  });

  test('a copy is not copied again, and neither is scenery', async () => {
    const { copy, store } = setup();
    await copy('gm', T1, 1);
    expect(await copy('gm', COPY, 1)).toStrictEqual({ ok: false, error: 'invalid_request' });
    store.board.tokens.push(
      boardToken({
        id: 'a0000000-0000-4000-8000-0000000000a1',
        side: 'ambient',
        ownerId: null,
        x: 7,
        y: 7,
      }),
    );
    expect(await copy('gm', 'a0000000-0000-4000-8000-0000000000a1', 1)).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  test('the count goes from one to the most copies there are', async () => {
    const { copy } = setup();
    expect(await copy('gm', T1, 0)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(await copy('gm', T1, 9)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(await copy('gm', T1, 8)).toMatchObject({ ok: true });
  });

  test('a board without room around the token refuses, and writes nothing', async () => {
    const store = table({}, { ...openMap(2, 2), fog: false });
    store.board.tokens = [boardToken({ x: 0, y: 0 })];
    const { copy } = setup(store);
    expect(await copy('gm', T1, 4)).toStrictEqual({ ok: false, error: 'no_room_for_copies' });
    expect(store.board.tokens).toHaveLength(1);
    expect(store.board.version).toBe(7);
  });

  test('a full board refuses', async () => {
    const store = table();
    store.board.tokens = Array.from({ length: 300 }, (_, n) =>
      boardToken({ id: `a1000000-0000-4000-8000-${String(n).padStart(12, '0')}`, x: 7, y: 7 }),
    );
    const { copy } = setup(store);
    expect(await copy('gm', 'a1000000-0000-4000-8000-000000000000', 1)).toStrictEqual({
      ok: false,
      error: 'board_full',
    });
  });

  test('the copies fit exactly in what is left of the board, and not one more', async () => {
    const store = table();
    store.board.tokens = Array.from({ length: 299 }, (_, n) =>
      boardToken({ id: `a1000000-0000-4000-8000-${String(n).padStart(12, '0')}`, x: 7, y: 7 }),
    );
    const { copy } = setup(store);
    const original = 'a1000000-0000-4000-8000-000000000000';
    expect(await copy('gm', original, 2)).toStrictEqual({ ok: false, error: 'board_full' });
    expect(await copy('gm', original, 1)).toMatchObject({ ok: true });
    expect(store.board.tokens).toHaveLength(300);
  });

  test('a stale version, an unknown profile and a failing store are told as they are', async () => {
    const { copy, store } = setup();
    expect(await copy('gm', T1, 1, 3)).toStrictEqual({ ok: false, error: 'stale_version' });
    store.failNextWrite('unavailable');
    expect(await copy('gm', T1, 1)).toStrictEqual({ ok: false, error: 'unavailable' });
    store.board.profileId = 'other';
    expect(await copy('gm', T1, 1)).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test.each([
    ['stale', 'stale_version'],
    ['not_found', 'token_not_found'],
    ['limit', 'board_full'],
    ['unavailable', 'unavailable'],
  ] as const)('a write that fails as %s answers %s', async (failure, error) => {
    const { copy, store } = setup();
    store.failNextPlace(failure);
    expect(await copy('gm', T1, 1)).toStrictEqual({ ok: false, error });
  });
});

describe('taking the copies away', () => {
  test('those of one token go at once and the original stays', async () => {
    const { store, copy, removeCopies } = setup();
    await copy('gm', T1, 3);
    await copy('gm', FOE, 1);
    const reply = await removeCopies('gm', T1);
    expect(reply).toMatchObject({ ok: true });
    expect(store.board.tokens.filter((token) => token.copyOf === T1)).toHaveLength(0);
    expect(store.board.tokens.filter((token) => token.copyOf === FOE)).toHaveLength(1);
    expect(store.board.tokens.some((token) => token.id === T1)).toBe(true);
  });

  test('naming a copy takes the copies of its original', async () => {
    const { store, copy, removeCopies } = setup();
    await copy('gm', T1, 2);
    await removeCopies('gm', COPY);
    expect(store.board.tokens).toHaveLength(4);
  });

  test('with no token every copy of the board goes', async () => {
    const { store, copy, removeCopies } = setup();
    await copy('gm', T1, 2);
    await copy('gm', FOE, 2);
    await removeCopies('gm');
    expect(store.board.tokens.map(({ id }) => id)).toHaveLength(4);
    expect(store.board.tokens.every((token) => token.copyOf === null)).toBe(true);
  });

  test('a token that is not there leaves the copies of the board where they are', async () => {
    const { store, copy, removeCopies } = setup();
    await copy('gm', T1, 2);
    expect(await removeCopies('gm', 'a0000000-0000-4000-8000-0000000000ff')).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
    expect(store.board.tokens).toHaveLength(6);
  });

  test('the answer holds what is left of the board, none of the copies taken', async () => {
    const { copy, removeCopies, store } = setup();
    await copy('gm', T1, 2);
    const reply = await removeCopies('gm', T1);
    expect(reply.ok && reply.tokens.map(({ id }) => id)).toStrictEqual(
      store.board.tokens.map(({ id }) => id),
    );
    expect(store.board.tokens).toHaveLength(4);
  });

  test('a board with no copy, or a token that is not there, has nothing to take', async () => {
    const { removeCopies } = setup();
    expect(await removeCopies('gm')).toStrictEqual({ ok: false, error: 'token_not_found' });
    expect(await removeCopies('gm', T2)).toStrictEqual({ ok: false, error: 'token_not_found' });
    expect(await removeCopies('gm', 'a0000000-0000-4000-8000-0000000000ff')).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
  });

  test('a request that is not one is refused and nothing is written', async () => {
    const { store, copy } = setup();
    await copy('gm', T1, 1);
    const before = store.board.version;
    const handler = createRemoveCopiesHandler({ store, roles: store, visionFor });
    for (const body of [
      null,
      'x',
      { boardId: BOARD },
      { boardId: BOARD, version: before, tokenId: 7 },
    ]) {
      expect(await handler('gm', body)).toStrictEqual({ ok: false, error: 'invalid_request' });
    }
    expect(store.board.version).toBe(before);
    expect(store.board.tokens.some((token) => token.copyOf !== null)).toBe(true);
  });

  test('only the game master does, on the version it saw', async () => {
    const { store, copy, removeCopies } = setup();
    await copy('gm', T1, 1);
    store.setRole('p1', 'player');
    expect(await removeCopies('p1')).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(await removeCopies('gm', undefined, 3)).toStrictEqual({
      ok: false,
      error: 'stale_version',
    });
    store.board.profileId = 'other';
    expect(await removeCopies('gm')).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test.each([
    ['stale', 'stale_version'],
    ['not_found', 'token_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a write that fails as %s answers %s', async (failure, error) => {
    const { store, copy, removeCopies } = setup();
    await copy('gm', T1, 1);
    store.failNextWrite(failure);
    expect(await removeCopies('gm')).toStrictEqual({ ok: false, error });
  });

  test('the answer of removing the original holds none of its copies', async () => {
    const { store, copy } = setup();
    await copy('gm', FOE, 2);
    const remove = createRemoveHandler({ store, roles: store, visionFor });
    const reply = await remove('gm', {
      boardId: BOARD,
      tokenId: FOE,
      version: store.board.version,
    });
    expect(reply.ok && reply.tokens.map(({ id }) => id)).toStrictEqual([T1, T2, HIDDEN_FOE]);
  });

  test('removing the original takes its copies with it', async () => {
    const { store, copy } = setup();
    await copy('gm', FOE, 2);
    const remove = createRemoveHandler({ store, roles: store, visionFor });
    await remove('gm', { boardId: BOARD, tokenId: FOE, version: store.board.version });
    expect(store.board.tokens.map(({ id }) => id)).toStrictEqual([T1, T2, expect.any(String)]);
  });
});
