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

  test('the game master sets that of any token, a foe included, and is told all of them', async () => {
    const { set, borderOf } = setup();
    const reply = await set('gm', { tokenId: FOE });
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(borderOf(FOE)).toBe(GOLD);
    expect(reply.ok && reply.tokens.map((token) => token.id)).toStrictEqual([
      T1,
      T2,
      FOE,
      HIDDEN_FOE,
    ]);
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

  test('null gives the token the colour of its side back', async () => {
    const { set, borderOf } = setup();
    await set('u1');
    expect(await set('u1', { color: null, version: 8 })).toMatchObject({ ok: true, version: 9 });
    expect(borderOf(T1)).toBeNull();
  });

  test('asking for the colour it has writes nothing and keeps the version', async () => {
    const { store, set } = setup();
    await set('u1');
    const writes = store.tokenWrites;
    const reply = await set('u1', { version: 8 });
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(store.tokenWrites).toBe(writes);
    expect(reply.ok && reply.tokens.find((token) => token.id === T1)?.borderColor).toBe(GOLD);
  });

  test('asking for none of a token that has none writes nothing either', async () => {
    const { store, set } = setup();
    expect(await set('u1', { color: null })).toMatchObject({ ok: true, version: 7 });
    expect(store.tokenWrites).toBe(0);
  });

  test('another colour is written', async () => {
    const { set, borderOf } = setup();
    await set('u1');
    expect(await set('u1', { color: '#ffcc01', version: 8 })).toMatchObject({
      ok: true,
      version: 9,
    });
    expect(borderOf(T1)).toBe('#ffcc01');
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

  test('a token that is not on the board is not found', async () => {
    expect(
      await setup().set('gm', { tokenId: 'a0000000-0000-4000-8000-0000000000ff' }),
    ).toStrictEqual({ ok: false, error: 'token_not_found' });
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

  test('an old version is stale', async () => {
    const { set, store } = setup();
    expect(await set('u1', { version: 6 })).toStrictEqual({ ok: false, error: 'stale_version' });
    expect(store.tokenWrites).toBe(0);
  });

  test.each([
    ['no body', null],
    ['no colour', { color: undefined }],
    ['a colour in capitals', { color: '#FFCC00' }],
    ['a token that is no id', { tokenId: 'T1' }],
    ['a version that is no number', { version: 'x' }],
  ])('refuses %s', async (_name, change) => {
    const { store } = setup();
    const handle = createBorderHandler({ store, roles: store });
    const body =
      change === null ? null : { boardId: BOARD, tokenId: T1, version: 7, color: GOLD, ...change };
    expect(await handle('u1', body)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(store.tokenWrites).toBe(0);
  });

  test.each([
    ['stale', 'stale_version'],
    ['not_found', 'token_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a write that fails as %s is %s', async (failure, error) => {
    const { store, set } = setup();
    store.failNextWrite(failure);
    expect(await set('u1')).toStrictEqual({ ok: false, error });
  });
});
