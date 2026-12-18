import { describe, expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import { createPatchHandler } from '../../../src/server/board/patchHandler';
import { withSheetHitPoints } from '../../../src/server/board/sheetHitPoints';
import { conditionIds } from '../../fakes/fakeBoardStore';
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

function setup(
  deps: {
    store?: ReturnType<typeof table>;
    visionFor?: typeof visionFor;
    /** What the catalog of conditions answers, or null for a handler that has none. */
    conditions?: typeof conditionIds | null;
  } = {},
) {
  const store = deps.store ?? table();
  const handle = createPatchHandler({
    store,
    roles: store,
    ...(deps.conditions === null ? {} : { conditions: { idsOf: deps.conditions ?? conditionIds } }),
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

describe('changing the hit points of a character', () => {
  const CHARACTER = 'e0000000-0000-4000-8000-000000000001';
  const world = () => {
    const base = setup();
    base.store.board.tokens[0] = boardToken({
      id: T1,
      ownerId: 'u1',
      characterId: CHARACTER,
      x: 1,
      y: 1,
      hpCurrent: 20,
      hpMax: 30,
    });
    base.store.sheets.set(CHARACTER, { current: 20, max: 30 });
    const handle = createPatchHandler({
      store: withSheetHitPoints(base.store, base.store),
      roles: base.store,
      vitals: base.store,
      visionFor,
    });
    const change = (hp: unknown, version = 7) =>
      handle('gm', { boardId: BOARD, tokenId: T1, version, hp });
    return { ...base, change };
  };

  test('is written on the sheet, and the answer and the token have what is left there', async () => {
    const { store, change } = world();
    const reply = await change({ current: 8, max: 30 });
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(reply.ok && reply.tokens.find((token) => token.id === T1)).toMatchObject({
      hpCurrent: 8,
      hpMax: 30,
    });
    expect(store.sheetWrites).toStrictEqual([{ characterId: CHARACTER, current: 8 }]);
    expect(store.sheets.get(CHARACTER)).toStrictEqual({ current: 8, max: 30 });
  });

  test('may leave it at 0 and fill it to the maximum', async () => {
    const { store, change } = world();
    expect(await change({ current: 0, max: 30 })).toMatchObject({ ok: true });
    expect(await change({ current: 30, max: 30 }, 8)).toMatchObject({ ok: true });
    expect(store.sheetWrites.map(({ current }) => current)).toStrictEqual([0, 30]);
  });

  test.each([
    ['takes none away', null],
    ['changes the most the sheet allows', { current: 8, max: 40 }],
    ['goes past the most', { current: 31, max: 30 }],
    ['goes below 0', { current: -1, max: 30 }],
  ])('refuses a change that %s', async (_, hp) => {
    const { store, change } = world();
    expect(await change(hp)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(store.sheetWrites).toStrictEqual([]);
    expect(store.board.version).toBe(7);
  });

  test('refuses it when the sheet cannot be read', async () => {
    const { store, change } = world();
    store.sheets.clear();
    expect(await change({ current: 8, max: 30 })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  test('refuses taking the hit points away when the sheet cannot be read either', async () => {
    const { store, change } = world();
    store.sheets.clear();
    expect(await change(null)).toStrictEqual({ ok: false, error: 'invalid_request' });
  });

  test('asking for what is left already writes no sheet', async () => {
    const { store, change } = world();
    expect(await change({ current: 20, max: 30 })).toMatchObject({ ok: true, version: 7 });
    expect(store.sheetWrites).toStrictEqual([]);
  });

  test('a store that keeps the token keeps what is left as the sheet has it', async () => {
    const { store, change } = world();
    await change({ current: 8, max: 30 });
    expect(store.board.tokens[0]).toMatchObject({
      characterId: CHARACTER,
      hpCurrent: 8,
      hpMax: 30,
    });
  });

  test.each([
    ['not_found', 'token_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a sheet that fails with %s answers %s', async (failure, error) => {
    const { store, change } = world();
    store.failNextSheetWrite(failure);
    expect(await change({ current: 8, max: 30 })).toStrictEqual({ ok: false, error });
  });

  test('a store that fails leaves the sheet alone', async () => {
    const { store, change } = world();
    store.failNextWrite('stale');
    expect(await change({ current: 8, max: 30 })).toStrictEqual({
      ok: false,
      error: 'stale_version',
    });
    expect(store.sheetWrites).toStrictEqual([]);
  });

  test('without a place to write sheets, a character keeps its hit points', async () => {
    const base = setup();
    base.store.board.tokens[0] = boardToken({
      id: T1,
      characterId: CHARACTER,
      hpMax: 30,
      hpCurrent: 20,
    });
    const handle = createPatchHandler({ store: base.store, roles: base.store, visionFor });
    expect(
      await handle('gm', { boardId: BOARD, tokenId: T1, version: 7, hp: { current: 8, max: 30 } }),
    ).toStrictEqual({ ok: false, error: 'invalid_request' });
  });

  test('a change that is about something else asks nothing of the sheet', async () => {
    const { store } = world();
    const handle = createPatchHandler({
      store: withSheetHitPoints(store, store),
      roles: store,
      vitals: store,
      visionFor,
    });
    expect(
      await handle('gm', { boardId: BOARD, tokenId: T1, version: 7, label: 'Nueva' }),
    ).toMatchObject({ ok: true, version: 8 });
    expect(store.sheetWrites).toStrictEqual([]);
  });

  test('the hit points of a token that is no character are its own, and no sheet hears of them', async () => {
    const { store } = world();
    const handle = createPatchHandler({
      store: withSheetHitPoints(store, store),
      roles: store,
      vitals: store,
      visionFor,
    });
    expect(
      await handle('gm', { boardId: BOARD, tokenId: FOE, version: 7, hp: { current: 1, max: 5 } }),
    ).toMatchObject({ ok: true, version: 8 });
    expect(store.sheetWrites).toStrictEqual([]);
  });
});

describe('changing the conditions and the exhaustion of a token', () => {
  /** The world with the foe already carrying what is given. */
  const carrying = (held: Partial<Pick<BoardToken, 'conditions' | 'exhaustion'>>) => {
    const world = setup();
    Object.assign(world.tokenOf(FOE) as BoardToken, held);
    return world;
  };

  test('the game master sets them: the version moves, the store keeps them and the answer holds them', async () => {
    const { store, patch, tokenOf } = setup();
    const reply = await patch('gm', { conditions: ['prone', 'blinded'], exhaustion: 3 });
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(reply.ok && reply.tokens.find((token) => token.id === FOE)).toMatchObject({
      conditions: ['blinded', 'prone'],
      exhaustion: 3,
    });
    expect(tokenOf(FOE)).toMatchObject({ conditions: ['blinded', 'prone'], exhaustion: 3 });
    expect(store.tokenWrites).toBe(1);
  });

  test('they are the whole list: what is left out is taken away', async () => {
    const { patch, tokenOf } = carrying({ conditions: ['prone', 'blinded'] });
    expect(await patch('gm', { conditions: ['prone'] })).toMatchObject({ ok: true });
    expect(tokenOf(FOE)?.conditions).toStrictEqual(['prone']);
    expect(await patch('gm', { conditions: [] }, FOE, 8)).toMatchObject({ ok: true });
    expect(tokenOf(FOE)?.conditions).toStrictEqual([]);
  });

  test('only the conditions leave the exhaustion as it is, and the other way round', async () => {
    const { patch, tokenOf } = setup({
      store: table({
        tokens: [boardToken({ id: FOE, side: 'foe', conditions: ['prone'], exhaustion: 2 })],
      }),
    });
    expect(await patch('gm', { conditions: ['stunned'] })).toMatchObject({ ok: true });
    expect(tokenOf(FOE)).toMatchObject({ conditions: ['stunned'], exhaustion: 2 });
    expect(await patch('gm', { exhaustion: 0 }, FOE, 8)).toMatchObject({ ok: true });
    expect(tokenOf(FOE)).toMatchObject({ conditions: ['stunned'], exhaustion: 0 });
  });

  test('another change leaves them as they are', async () => {
    const { patch, tokenOf } = setup({
      store: table({
        tokens: [boardToken({ id: FOE, side: 'foe', conditions: ['prone'], exhaustion: 2 })],
      }),
    });
    expect(await patch('gm', { label: 'Orca' })).toMatchObject({ ok: true });
    expect(tokenOf(FOE)).toMatchObject({ conditions: ['prone'], exhaustion: 2, label: 'Orca' });
  });

  test('asking for what the token has writes nothing and keeps the version, whatever the order', async () => {
    const { store, patch } = carrying({ conditions: ['blinded', 'prone'], exhaustion: 2 });
    for (const change of [
      { conditions: ['blinded', 'prone'] },
      { conditions: ['prone', 'blinded'] },
      { exhaustion: 2 },
      { conditions: ['prone', 'blinded'], exhaustion: 2 },
    ]) {
      expect(await patch('gm', change)).toMatchObject({ ok: true, version: 7 });
    }
    expect(store.tokenWrites).toBe(0);
  });

  test('a difference in the conditions alone, or in the exhaustion alone, is a write', async () => {
    const { store, patch } = carrying({ conditions: ['blinded'], exhaustion: 2 });
    await patch('gm', { conditions: ['blinded'], exhaustion: 2 });
    expect(store.tokenWrites).toBe(0);
    await patch('gm', { conditions: ['prone'], exhaustion: 2 }, FOE, 7);
    await patch('gm', { conditions: ['prone'], exhaustion: 3 }, FOE, 8);
    expect(store.tokenWrites).toBe(2);
  });

  test('a condition the profile does not have, or a list with no catalog to check it, is refused and nothing is written', async () => {
    const { store, patch } = setup();
    expect(await patch('gm', { conditions: ['prone', 'dazed'] })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await patch('gm', { conditions: ['exhaustion'] })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    const unchecked = setup({ conditions: null });
    expect(await unchecked.patch('gm', { conditions: ['prone'] })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    const unknown = setup({ conditions: async () => null });
    expect(await unknown.patch('gm', { conditions: [] })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(store.tokenWrites + unchecked.store.tokenWrites + unknown.store.tokenWrites).toBe(0);
  });

  test('the exhaustion needs no catalog', async () => {
    const { patch, tokenOf } = setup({ conditions: null });
    expect(await patch('gm', { exhaustion: 1 })).toMatchObject({ ok: true });
    expect(tokenOf(FOE)?.exhaustion).toBe(1);
  });

  test('is refused for a token with copies, or a copy: a difference would tell which is real', async () => {
    const COPY = 'c0000000-0000-4000-8000-000000000001';
    const { store, patch, tokenOf } = setup();
    store.board.tokens.push(boardToken({ ...tokenOf(FOE), id: COPY, x: 5, y: 5, copyOf: FOE }));
    expect(await patch('gm', { conditions: ['prone'] }, FOE)).toStrictEqual({
      ok: false,
      error: 'token_linked',
    });
    expect(await patch('gm', { exhaustion: 1 }, COPY)).toStrictEqual({
      ok: false,
      error: 'token_linked',
    });
    expect(store.tokenWrites).toBe(0);
  });

  test('a player cannot, and the board is not even there for them', async () => {
    const { store, patch } = setup();
    expect(await patch(DAN, { conditions: ['prone'] })).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
    expect(store.tokenWrites).toBe(0);
  });
});
