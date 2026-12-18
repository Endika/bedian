import { describe, expect, test } from 'vitest';
import type { TokenBar } from '../../../src/domain/board/tokenBars';
import { createBarsHandler } from '../../../src/server/board/barsHandler';
import { BOARD, boardToken, FOE, HIDDEN_FOE, T1, T2, table } from './boardFixtures';

const fuerza: TokenBar = { name: 'Fuerza', current: 4, max: 10, extra: 5, shown: false };
const magia: TokenBar = { name: 'Magia', current: 1, max: 3, extra: 0, shown: true };
const BARS = [fuerza, null, magia];

function setup(store = table()) {
  const handle = createBarsHandler({ store, roles: store });
  return {
    store,
    set: (user: string, change: Record<string, unknown> = {}) =>
      handle(user, {
        boardId: BOARD,
        tokenId: T1,
        version: store.board.version,
        bars: BARS,
        ...change,
      }),
    barsOf: (id: string) => store.board.tokens.find((token) => token.id === id)?.bars,
  };
}

describe('setting the bars of a token', () => {
  test('the person who carries it sets them, the version moves and the answer tells them all of their own', async () => {
    const { store, set, barsOf } = setup();
    const reply = await set('u1');
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(barsOf(T1)).toStrictEqual(BARS);
    expect(store.board.version).toBe(8);
    expect(reply.ok && reply.tokens.find((token) => token.id === T1)?.bars).toStrictEqual(BARS);
  });

  test('the game master sets those of any token, a foe included, and is told all of them', async () => {
    const { set, barsOf } = setup();
    const reply = await set('gm', { tokenId: FOE });
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(barsOf(FOE)).toStrictEqual(BARS);
    expect(reply.ok && reply.tokens.map((token) => token.id)).toStrictEqual([
      T1,
      T2,
      FOE,
      HIDDEN_FOE,
    ]);
  });

  test('the game master sets those of a hidden foe too', async () => {
    const { set, barsOf } = setup();
    expect(await set('gm', { tokenId: HIDDEN_FOE })).toMatchObject({ ok: true });
    expect(barsOf(HIDDEN_FOE)).toStrictEqual(BARS);
  });

  test('another player is told of the bars of the other tokens only where they are shown to the table', async () => {
    const store = table();
    store.board.tokens[0] = boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1, bars: BARS });
    store.board.tokens[1] = boardToken({ id: T2, ownerId: 'u2', x: 6, y: 6, bars: BARS });
    const { set } = setup(store);
    const reply = await set('u2', { tokenId: T2, bars: [null, null, null] });
    expect(reply.ok && reply.tokens.map((token) => [token.id, token.bars])).toStrictEqual([
      [T1, [null, null, magia]],
      [T2, [null, null, null]],
      [FOE, [null, null, null]],
    ]);
  });

  test('takes them all away with three empty places', async () => {
    const { set, barsOf } = setup();
    await set('u1');
    await set('u1', { bars: [null, null, null], version: 8 });
    expect(barsOf(T1)).toStrictEqual([null, null, null]);
  });

  test('asking for the bars it has writes nothing and keeps the version, whatever order the keys come in', async () => {
    const { store, set } = setup();
    await set('u1');
    const writes = store.tokenWrites;
    const reordered = [
      { shown: false, extra: 5, max: 10, current: 4, name: 'Fuerza' },
      null,
      { shown: true, extra: 0, max: 3, current: 1, name: 'Magia' },
    ];
    const reply = await set('u1', { bars: reordered, version: 8 });
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(store.tokenWrites).toBe(writes);
    expect(reply.ok && reply.tokens.find((token) => token.id === T1)?.bars).toStrictEqual(BARS);
  });

  test.each([
    ['a name that differs', [{ ...fuerza, name: 'Furia' }, null, magia]],
    ['a current that differs', [{ ...fuerza, current: 5 }, null, magia]],
    ['a maximum that differs', [{ ...fuerza, max: 11 }, null, magia]],
    ['an extra that differs', [{ ...fuerza, extra: 6 }, null, magia]],
    ['a shown that differs', [{ ...fuerza, shown: true }, null, magia]],
    ['a bar in a place that was empty', [fuerza, fuerza, magia]],
    ['an empty place that had a bar', [fuerza, null, null]],
  ])('writes for %s', async (_name, bars) => {
    const { store, set, barsOf } = setup();
    await set('u1');
    const reply = await set('u1', { bars, version: 8 });
    expect(reply).toMatchObject({ ok: true, version: 9 });
    expect(barsOf(T1)).toStrictEqual(bars);
    expect(store.board.version).toBe(9);
  });
});

describe('who may set the bars', () => {
  test('a player cannot set those of the token of another person', async () => {
    const { set, barsOf } = setup();
    expect(await set('u2')).toStrictEqual({ ok: false, error: 'not_your_token' });
    expect(barsOf(T1)).toStrictEqual([null, null, null]);
  });

  test('nor those of a foe they are shown', async () => {
    expect(await setup().set('u1', { tokenId: FOE })).toStrictEqual({
      ok: false,
      error: 'not_your_token',
    });
  });

  test('a token they are not shown answers as one that does not exist', async () => {
    expect(await setup().set('u1', { tokenId: HIDDEN_FOE })).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
  });

  test('a token that is not on the board is not found, for a player and for the game master', async () => {
    const missing = 'a0000000-0000-4000-8000-0000000000ff';
    const { set } = setup();
    expect(await set('u1', { tokenId: missing })).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
    expect(await set('gm', { tokenId: missing })).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
  });

  test('a player is shown only the active board', async () => {
    const store = table({ active: false });
    const { set } = setup(store);
    expect(await set('u1')).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(await set('gm')).toMatchObject({ ok: true });
  });

  test('someone who is not in the campaign, or a board that is not there, finds no board', async () => {
    const { set } = setup();
    expect(await set('stranger')).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(await set('u1', { boardId: 'b0000000-0000-4000-8000-0000000000ff' })).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
  });
});

describe('what is refused', () => {
  test('a token with copies, or a copy, keeps its bars: a difference would tell which is which', async () => {
    const store = table();
    store.board.tokens.push(
      boardToken({
        id: 'c0000000-0000-4000-8000-000000000001',
        side: 'foe',
        ownerId: null,
        x: 5,
        y: 4,
        label: 'Orco',
        visibleToParty: true,
        copyOf: FOE,
      }),
    );
    const { set, barsOf } = setup(store);
    expect(await set('gm', { tokenId: FOE })).toStrictEqual({ ok: false, error: 'token_linked' });
    expect(await set('gm', { tokenId: 'c0000000-0000-4000-8000-000000000001' })).toStrictEqual({
      ok: false,
      error: 'token_linked',
    });
    expect(barsOf(FOE)).toStrictEqual([null, null, null]);
  });

  test('an old version is stale, before anything else is said of the token', async () => {
    const { set, store } = setup();
    expect(await set('u2', { version: 6 })).toStrictEqual({ ok: false, error: 'stale_version' });
    expect(store.tokenWrites).toBe(0);
  });

  test.each([
    ['no body', null],
    ['no bars', { bars: undefined }],
    ['two places', { bars: [null, null] }],
    ['a bar that is not one', { bars: [{ name: 'x' }, null, null] }],
    ['a bar of a maximum of 0', { bars: [{ ...fuerza, max: 0, current: 0 }, null, null] }],
    ['a token that is no id', { tokenId: 'T1' }],
    ['a version that is no number', { version: 'x' }],
  ])('refuses %s', async (_name, change) => {
    const { store } = setup();
    const handle = createBarsHandler({ store, roles: store });
    const body =
      change === null ? null : { boardId: BOARD, tokenId: T1, version: 7, bars: BARS, ...change };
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
