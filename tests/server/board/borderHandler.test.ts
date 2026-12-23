import { describe, expect, test } from 'vitest';
import { createBorderHandler } from '../../../src/server/board/borderHandler';
import { BOARD, boardToken, FOE, HIDDEN_FOE, T1, T2, table } from './boardFixtures';

const GOLD = '#ffcc00';

function setup(store = table()) {
  const handle = createBorderHandler({ store, roles: store });
  return {
    store,
    set: (user: string, change: Record<string, unknown> = {}) =>
      handle(user, {
        boardId: BOARD,
        tokenId: T1,
        version: store.board.version,
        color: GOLD,
        ...change,
      }),
    borderOf: (id: string) => store.board.tokens.find((token) => token.id === id)?.borderColor,
  };
}

describe('setting the border colour of a token', () => {
  test('the person who carries it sets it, the version moves and the answer holds the token with it', async () => {
    const { store, set, borderOf } = setup();
    const reply = await set('u1');
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(borderOf(T1)).toBe(GOLD);
    expect(store.board.version).toBe(8);
    expect(reply.ok && reply.tokens.find((token) => token.id === T1)?.borderColor).toBe(GOLD);
  });

  test('the game master sets that of a hidden foe too', async () => {
    const { set, borderOf } = setup();
    expect(await set('gm', { tokenId: HIDDEN_FOE })).toMatchObject({ ok: true });
    expect(borderOf(HIDDEN_FOE)).toBe(GOLD);
  });

  test('another player is told only of the tokens they are shown, with the colours they have', async () => {
    const store = table();
    store.board.tokens[0] = boardToken({
      id: T1,
      ownerId: 'u1',
      x: 1,
      y: 1,
      borderColor: '#000000',
    });
    const { set } = setup(store);
    const reply = await set('u2', { tokenId: T2 });
    expect(reply.ok && reply.tokens.map((token) => [token.id, token.borderColor])).toStrictEqual([
      [T1, '#000000'],
      [T2, GOLD],
      [FOE, null],
    ]);
  });

  test('asking for none of a token that has none writes nothing either', async () => {
    const { store, set } = setup();
    expect(await set('u1', { color: null })).toMatchObject({ ok: true, version: 7 });
    expect(store.tokenWrites).toBe(0);
  });
});

describe('who may set the border colour', () => {
  test('a player cannot set that of the token of another person, nor of a foe', async () => {
    const { set, borderOf } = setup();
    expect(await set('u2')).toStrictEqual({ ok: false, error: 'not_your_token' });
    expect(await set('u1', { tokenId: FOE })).toStrictEqual({ ok: false, error: 'not_your_token' });
    expect(borderOf(T1)).toBeNull();
  });

  test('a token they are not shown answers as one that does not exist', async () => {
    expect(await setup().set('u1', { tokenId: HIDDEN_FOE })).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
  });

  test('a player is shown only the active board', async () => {
    const { set } = setup(table({ active: false }));
    expect(await set('u1')).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(await set('gm')).toMatchObject({ ok: true });
  });

  test('someone who is not in the campaign finds no board', async () => {
    expect(await setup().set('stranger')).toStrictEqual({ ok: false, error: 'board_not_found' });
  });
});

describe('what is refused', () => {
  test('a token with copies keeps its colour: a difference would tell which is which', async () => {
    const store = table();
    store.board.tokens.push(
      boardToken({
        id: 'c0000000-0000-4000-8000-000000000001',
        side: 'foe',
        ownerId: null,
        x: 5,
        y: 4,
        visibleToParty: true,
        copyOf: FOE,
      }),
    );
    const { set, borderOf } = setup(store);
    expect(await set('gm', { tokenId: FOE })).toStrictEqual({ ok: false, error: 'token_linked' });
    expect(await set('gm', { tokenId: 'c0000000-0000-4000-8000-000000000001' })).toStrictEqual({
      ok: false,
      error: 'token_linked',
    });
    expect(borderOf(FOE)).toBeNull();
  });

  test('refuses a colour in capitals', async () => {
    const { store } = setup();
    const handle = createBorderHandler({ store, roles: store });
    const body = { boardId: BOARD, tokenId: T1, version: 7, color: '#FFCC00' };
    expect(await handle('u1', body)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(store.tokenWrites).toBe(0);
  });

  test.each([['not_found', 'token_not_found']] as const)(
    'a write that fails as %s is %s',
    async (failure, error) => {
      const { store, set } = setup();
      store.failNextWrite(failure);
      expect(await set('u1')).toStrictEqual({ ok: false, error });
    },
  );
});
