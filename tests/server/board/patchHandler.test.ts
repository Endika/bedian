import { describe, expect, test } from 'vitest';
import { createPatchHandler } from '../../../src/server/board/patchHandler';
import {
  BOARD,
  boardToken,
  FOE,
  HIDDEN_FOE,
  T1,
  table,
  visionFor,
  walledAcross,
} from './boardFixtures';

const DAN = 'd0000000-0000-4000-8000-000000000001';
const GM = 'd0000000-0000-4000-8000-000000000002';

function setup(deps: { store?: ReturnType<typeof table>; visionFor?: typeof visionFor } = {}) {
  const store = deps.store ?? table();
  const handle = createPatchHandler({
    store,
    roles: store,
    visionFor: deps.visionFor ?? visionFor,
  });
  const patch = (user: string, change: Record<string, unknown>, tokenId = FOE, version = 7) =>
    handle(user, { boardId: BOARD, tokenId, version, ...change });
  const tokenOf = (id: string) => store.board.tokens.find((token) => token.id === id);
  return { store, handle, patch, tokenOf };
}

describe('changing a token that has copies, or is one', () => {
  const COPY = 'c0000000-0000-4000-8000-000000000001';
  const withCopy = () => {
    const world = setup();
    world.store.board.tokens.push(
      boardToken({ ...world.tokenOf(FOE), id: COPY, x: 5, y: 5, copyOf: FOE }),
    );
    return world;
  };

  test('is refused for the original and for the copy, whatever the change: a difference would tell which is real', async () => {
    const { store, patch } = withCopy();
    expect(await patch('gm', { label: 'Otro' }, FOE)).toStrictEqual({
      ok: false,
      error: 'token_linked',
    });
    expect(await patch('gm', { hidden: true }, COPY)).toStrictEqual({
      ok: false,
      error: 'token_linked',
    });
    expect(store.board.version).toBe(7);
  });

  test('asking for what already is changes nothing and is no refusal', async () => {
    const { patch } = withCopy();
    expect(await patch('gm', { hidden: false }, FOE)).toMatchObject({ ok: true, version: 7 });
  });
});

describe('changing a token', () => {
  test('the game master hides it: the version moves, the answer holds all the tokens and the store the change', async () => {
    const { store, patch, tokenOf } = setup();
    const reply = await patch('gm', { hidden: true });
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(reply.ok && reply.tokens).toHaveLength(4);
    expect(reply.ok && reply.tokens.find((token) => token.id === FOE)?.hidden).toBe(true);
    expect(tokenOf(FOE)?.hidden).toBe(true);
    expect(store.board.version).toBe(8);
  });

  test('shows a hidden one again', async () => {
    const { patch, tokenOf } = setup();
    expect(await patch('gm', { hidden: false }, HIDDEN_FOE)).toMatchObject({ ok: true });
    expect(tokenOf(HIDDEN_FOE)?.hidden).toBe(false);
  });

  test('renames it, with the label trimmed', async () => {
    const { patch, tokenOf } = setup();
    expect(await patch('gm', { label: ' Gran orco ' })).toMatchObject({ ok: true });
    expect(tokenOf(FOE)?.label).toBe('Gran orco');
  });

  test('changes its side, and only what was asked changes', async () => {
    const { patch, tokenOf } = setup();
    expect(await patch('gm', { side: 'neutral' })).toMatchObject({ ok: true });
    expect(tokenOf(FOE)).toMatchObject({ side: 'neutral', hidden: false, label: 'Orco' });
  });

  test('changes several at once', async () => {
    const { patch, tokenOf } = setup();
    await patch('gm', { side: 'ambient', hidden: true, label: 'Estatua' });
    expect(tokenOf(FOE)).toMatchObject({ side: 'ambient', hidden: true, label: 'Estatua' });
  });

  test('a background character that leaves the ambient side leaves its script behind, and keeps it otherwise', async () => {
    const { store, patch, tokenOf } = setup();
    store.board.tokens[2] = boardToken({
      id: FOE,
      side: 'ambient',
      ownerId: null,
      ambientScript: 'guardia-de-ronda',
    });
    await patch('gm', { label: 'Guardia del puente' });
    expect(tokenOf(FOE)?.ambientScript).toBe('guardia-de-ronda');
    await patch('gm', { side: 'neutral' }, FOE, 8);
    expect(tokenOf(FOE)).toMatchObject({ side: 'neutral', ambientScript: null });
  });

  test('a token that leaves the party loses its owner', async () => {
    const { patch, tokenOf } = setup();
    expect(tokenOf(T1)?.ownerId).toBe('u1');
    await patch('gm', { side: 'neutral' }, T1);
    expect(tokenOf(T1)).toMatchObject({ side: 'neutral', ownerId: null });
  });

  test('a token that stays in the party keeps its owner, whatever else changes', async () => {
    const { patch, tokenOf } = setup();
    await patch('gm', { side: 'party', label: 'Aldara la Bella' }, T1);
    expect(tokenOf(T1)).toMatchObject({ ownerId: 'u1', label: 'Aldara la Bella' });
  });

  test('a token that joins the party has no owner until someone gives it one', async () => {
    const { patch, tokenOf } = setup();
    await patch('gm', { side: 'party' });
    expect(tokenOf(FOE)).toMatchObject({ side: 'party', ownerId: null });
  });

  test('gives a token of the party to a player of the campaign, and takes it from them', async () => {
    const { store, patch, tokenOf } = setup();
    store.setRole(DAN, 'player');
    expect(await patch('gm', { ownerId: DAN }, T1)).toMatchObject({ ok: true, version: 8 });
    expect(tokenOf(T1)?.ownerId).toBe(DAN);
    expect(await patch('gm', { ownerId: null }, T1, 8)).toMatchObject({ ok: true, version: 9 });
    expect(tokenOf(T1)?.ownerId).toBeNull();
  });

  test('a token that leaves the party and comes back can be given its owner again', async () => {
    const { store, patch, tokenOf } = setup();
    store.setRole(DAN, 'player');
    await patch('gm', { side: 'foe' }, T1);
    expect(tokenOf(T1)).toMatchObject({ side: 'foe', ownerId: null });
    await patch('gm', { side: 'party', ownerId: DAN }, T1, 8);
    expect(tokenOf(T1)).toMatchObject({ side: 'party', ownerId: DAN });
  });

  test('the owner is only for a token that is of the party when the change is made', async () => {
    const { store, patch } = setup();
    store.setRole(DAN, 'player');
    expect(await patch('gm', { ownerId: DAN })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await patch('gm', { side: 'neutral', ownerId: DAN }, T1)).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(store.tokenWrites).toBe(0);
  });

  test('taking the owner away from a token that is not of the party is no change', async () => {
    const { store, patch } = setup();
    expect(await patch('gm', { ownerId: null })).toMatchObject({ ok: true, version: 7 });
    expect(store.tokenWrites).toBe(0);
  });

  test('an owner who is the game master, or not in the campaign, is no player: nothing is written', async () => {
    const { store, patch } = setup();
    store.setRole(GM, 'gm');
    for (const ownerId of [GM, DAN]) {
      expect(await patch('gm', { ownerId }, T1)).toStrictEqual({
        ok: false,
        error: 'owner_not_player',
      });
    }
    expect(store.tokenWrites).toBe(0);
  });

  test('a token of the party cannot be hidden, nor can a hidden token join it hidden', async () => {
    const { store, patch } = setup();
    expect(await patch('gm', { hidden: true }, T1)).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await patch('gm', { side: 'party' }, HIDDEN_FOE)).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await patch('gm', { side: 'party', hidden: true }, FOE)).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(store.tokenWrites).toBe(0);
  });

  test('a hidden token joins the party in the same change that shows it', async () => {
    const { patch, tokenOf } = setup();
    expect(await patch('gm', { side: 'party', hidden: false }, HIDDEN_FOE)).toMatchObject({
      ok: true,
    });
    expect(tokenOf(HIDDEN_FOE)).toMatchObject({ side: 'party', hidden: false });
  });

  test('a token of the party that was hidden before can still be renamed, or shown', async () => {
    const legacy = boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1, hidden: true });
    const { patch, tokenOf } = setup({ store: table({ tokens: [legacy] }) });
    expect(await patch('gm', { label: 'Aldara la Bella' }, T1)).toMatchObject({ ok: true });
    expect(tokenOf(T1)).toMatchObject({ hidden: true, label: 'Aldara la Bella' });
    expect(await patch('gm', { hidden: false }, T1, 8)).toMatchObject({ ok: true });
    expect(tokenOf(T1)?.hidden).toBe(false);
  });

  test('asking for what already is writes nothing and keeps the version', async () => {
    const { store, patch } = setup();
    for (const change of [
      { hidden: false },
      { side: 'foe' },
      { label: 'Orco' },
      { label: ' Orco ' },
      { hidden: false, side: 'foe', label: 'Orco' },
    ]) {
      const reply = await patch('gm', change);
      expect(reply).toMatchObject({ ok: true, version: 7 });
      expect(reply.ok && reply.tokens).toHaveLength(4);
    }
    expect(store.tokenWrites).toBe(0);
    expect(store.board.version).toBe(7);
  });

  test('a change in any one of the three is a write', async () => {
    const { store, patch } = setup();
    await patch('gm', { hidden: false, side: 'foe', label: 'Orco' }, FOE, 7);
    expect(store.tokenWrites).toBe(0);
    await patch('gm', { hidden: false, side: 'foe', label: 'Orca' }, FOE, 7);
    await patch('gm', { hidden: true, side: 'foe', label: 'Orca' }, FOE, 8);
    await patch('gm', { hidden: true, side: 'neutral', label: 'Orca' }, FOE, 9);
    expect(store.tokenWrites).toBe(3);
  });

  test('a token outside the party that still has an owner is put right even when nothing else changes', async () => {
    const stray = boardToken({ id: FOE, side: 'foe', ownerId: 'u1', x: 4, y: 4, label: 'Orco' });
    const { store, patch, tokenOf } = setup({ store: table({ tokens: [stray] }) });
    expect(await patch('gm', { side: 'foe' })).toMatchObject({ ok: true, version: 8 });
    expect(tokenOf(FOE)?.ownerId).toBeNull();
    expect(store.tokenWrites).toBe(1);
  });

  test('a token that joins the party lets it see what was out of its sight', async () => {
    const above = boardToken({ id: T1, x: 1, y: 1 });
    const watcher = boardToken({ id: FOE, side: 'foe', ownerId: null, x: 4, y: 4, label: 'A' });
    const unseen = boardToken({ id: HIDDEN_FOE, side: 'foe', ownerId: null, x: 4, y: 5 });
    const { store, patch, tokenOf } = setup({
      store: table({ tokens: [above, watcher, unseen] }, walledAcross()),
    });
    expect(tokenOf(HIDDEN_FOE)?.visibleToParty).toBe(false);
    const reply = await patch('gm', { side: 'party' });
    expect(reply.ok && reply.tokens.find((token) => token.id === HIDDEN_FOE)?.visibleToParty).toBe(
      true,
    );
    expect(tokenOf(HIDDEN_FOE)?.visibleToParty).toBe(true);
    expect(store.fog.bits.some((byte) => byte !== 0)).toBe(true);
  });

  test('a player, or a stranger, is told the board is not there and nothing is written', async () => {
    const { store, patch } = setup();
    for (const user of ['u1', 'stranger']) {
      expect(await patch(user, { hidden: true })).toStrictEqual({
        ok: false,
        error: 'board_not_found',
      });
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
        hidden: true,
      }),
    ).toStrictEqual({ ok: false, error: 'board_not_found' });
  });

  test('a version other than the board is at is refused', async () => {
    const { store, patch } = setup();
    expect(await patch('gm', { hidden: true }, FOE, 6)).toStrictEqual({
      ok: false,
      error: 'stale_version',
    });
    expect(store.tokenWrites).toBe(0);
  });

  test('a token that is not on the board is not found', async () => {
    const { patch } = setup();
    expect(
      await patch('gm', { hidden: true }, 'a0000000-0000-4000-8000-0000000000aa'),
    ).toStrictEqual({ ok: false, error: 'token_not_found' });
  });

  test('a request with nothing to change is an invalid request', async () => {
    const { patch } = setup();
    expect(await patch('gm', {})).toStrictEqual({ ok: false, error: 'invalid_request' });
  });

  test('a profile the server does not know is unavailable', async () => {
    const { store, patch } = setup({ visionFor: () => null });
    expect(await patch('gm', { hidden: true })).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(store.tokenWrites).toBe(0);
  });

  test.each([
    ['stale', 'stale_version'],
    ['not_found', 'token_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a store that fails with %s answers %s', async (failure, error) => {
    const { store, patch } = setup();
    store.failNextWrite(failure);
    expect(await patch('gm', { hidden: true })).toStrictEqual({ ok: false, error });
  });
});

describe('changing the hit points of a token', () => {
  test('the game master sets them: the version moves and the store keeps them', async () => {
    const { store, patch, tokenOf } = setup();
    const reply = await patch('gm', { hp: { current: 4, max: 11 } });
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(tokenOf(FOE)).toMatchObject({ hpCurrent: 4, hpMax: 11 });
    expect(store.board.version).toBe(8);
  });

  test('takes them away with null', async () => {
    const { patch, tokenOf } = setup();
    await patch('gm', { hp: { current: 4, max: 11 } });
    const reply = await patch('gm', { hp: null }, FOE, 8);
    expect(reply).toMatchObject({ ok: true, version: 9 });
    expect(tokenOf(FOE)).toMatchObject({ hpCurrent: null, hpMax: null });
  });

  test('leaves them as they are when the change is about something else', async () => {
    const { patch, tokenOf } = setup();
    await patch('gm', { hp: { current: 4, max: 11 } });
    await patch('gm', { label: 'Gran orco' }, FOE, 8);
    expect(tokenOf(FOE)).toMatchObject({ hpCurrent: 4, hpMax: 11, label: 'Gran orco' });
  });

  test('asking for the same writes nothing and keeps the version', async () => {
    const { store, patch } = setup();
    await patch('gm', { hp: { current: 4, max: 11 } });
    const writes = store.tokenWrites;
    expect(await patch('gm', { hp: { current: 4, max: 11 } }, FOE, 8)).toMatchObject({
      ok: true,
      version: 8,
    });
    expect(store.tokenWrites).toBe(writes);
  });

  test('a change of only the maximum, or only what is left, is a change', async () => {
    const { patch, tokenOf } = setup();
    await patch('gm', { hp: { current: 4, max: 11 } });
    expect(await patch('gm', { hp: { current: 4, max: 12 } }, FOE, 8)).toMatchObject({
      version: 9,
    });
    expect(await patch('gm', { hp: { current: 5, max: 12 } }, FOE, 9)).toMatchObject({
      version: 10,
    });
    expect(tokenOf(FOE)).toMatchObject({ hpCurrent: 5, hpMax: 12 });
  });

  test('a player cannot, and the board is not even there for them', async () => {
    const { patch, tokenOf } = setup();
    expect(await patch(DAN, { hp: { current: 1, max: 1 } })).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
    expect(tokenOf(FOE)?.hpCurrent).toBeNull();
  });

  test('is refused for a token with copies, as for any change: a difference would tell which is real', async () => {
    const { store, patch } = setup();
    store.board.tokens.push(
      boardToken({ id: 'c0000000-0000-4000-8000-000000000001', x: 5, y: 5, copyOf: FOE }),
    );
    expect(await patch('gm', { hp: { current: 1, max: 1 } })).toStrictEqual({
      ok: false,
      error: 'token_linked',
    });
  });
});
