import { describe, expect, test } from 'vitest';
import { encodeFog } from '../../../src/application/board/fogCodec';
import { packMap } from '../../../src/application/board/mapCodec';
import { COVER_PORTRAITS } from '../../../src/content/people/coverPortraits';
import { createCopyHandler } from '../../../src/server/board/copyHandler';
import { createDisguiseHandler } from '../../../src/server/board/disguiseHandler';
import { createPatchHandler } from '../../../src/server/board/patchHandler';
import { tokensFor } from '../../../src/server/board/playerView';
import { createRevealHandler } from '../../../src/server/board/revealHandler';
import { createViewHandler } from '../../../src/server/board/viewHandler';
import { BOARD, boardToken, FOE, HIDDEN_FOE, T1, T2, table, visionFor } from './boardFixtures';

const NEW_ID = () => 'c0000000-0000-4000-8000-000000000001';

function setup(store = table()) {
  const disguise = createDisguiseHandler({
    store,
    roles: store,
    visionFor,
    portraits: COVER_PORTRAITS,
  });
  const reveal = createRevealHandler({ store, roles: store, visionFor });
  return {
    store,
    disguise: (user: string, change: Record<string, unknown> = {}, version = store.board.version) =>
      disguise(user, {
        boardId: BOARD,
        tokenId: FOE,
        version,
        label: 'La posadera',
        side: 'neutral',
        ...change,
      }),
    reveal: (user: string, tokenId = FOE, version = store.board.version) =>
      reveal(user, { boardId: BOARD, tokenId, version }),
    tokenOf: (id: string) => store.board.tokens.find((token) => token.id === id),
  };
}

const COVER = { label: 'La posadera', side: 'neutral', portrait: null };

describe('disguising a token', () => {
  test('the game master gives it another name and side: the truth stays with it, the cover is kept apart', async () => {
    const { store, disguise, tokenOf } = setup();
    const reply = await disguise('gm');
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(tokenOf(FOE)).toMatchObject({ label: 'Orco', side: 'foe', cover: COVER });
    expect(reply.ok && reply.tokens.find((token) => token.id === FOE)?.cover).toStrictEqual(COVER);
    expect(store.board.version).toBe(8);
  });

  test('a player is shown the cover as the name and the side, and no sign that there is one', async () => {
    const { store, disguise } = setup();
    await disguise('gm');
    const shown = tokensFor('player', store.board.tokens, null);
    const seen = shown.find((token) => token.id === FOE);
    expect(seen).toMatchObject({ label: 'La posadera', side: 'neutral', cover: null });
    expect(JSON.stringify(shown)).not.toContain('Orco');
    expect(tokensFor('gm', store.board.tokens, null).find((token) => token.id === FOE)?.label).toBe(
      'Orco',
    );
  });

  test('neither the view as the party nor as a person tells the truth', async () => {
    const { store, disguise } = setup();
    await disguise('gm');
    const ANA = 'd0000000-0000-4000-8000-000000000001';
    store.setRole(ANA, 'player');
    const view = createViewHandler({
      store,
      roles: store,
      seats: store,
      visionFor,
      encode: { map: packMap, fog: encodeFog },
    });
    for (const viewer of ['party', ANA]) {
      const reply = await view('gm', { boardId: BOARD, as: viewer });
      expect(JSON.stringify(reply)).not.toContain('Orco');
      expect(JSON.stringify(reply)).toContain('La posadera');
    }
    expect(JSON.stringify(await view(ANA, { boardId: BOARD, as: 'party' }))).not.toContain('Orco');
  });

  test('the cover may be changed, and asking for the one it has writes nothing', async () => {
    const { store, disguise, tokenOf } = setup();
    await disguise('gm');
    expect(await disguise('gm', { label: 'El posadero', side: 'foe' })).toMatchObject({
      ok: true,
      version: 9,
    });
    expect(tokenOf(FOE)?.cover).toStrictEqual({
      label: 'El posadero',
      side: 'foe',
      portrait: null,
    });
    expect(await disguise('gm', { label: 'El posadero', side: 'foe' })).toMatchObject({
      ok: true,
      version: 9,
    });
    expect(store.tokenWrites).toBe(2);
  });

  test('the group sees the portrait that the game master picked, and another one is another cover', async () => {
    const { store, disguise } = setup();
    const shown = () => tokensFor('player', store.board.tokens, null).find(({ id }) => id === FOE);
    await disguise('gm', { portrait: 'gente-tabernera' });
    expect(shown()?.defaultPortrait).toBe('gente-tabernera');
    await disguise('gm', { portrait: 'gente-tabernera' });
    expect(store.tokenWrites).toBe(1);
    await disguise('gm', { portrait: null });
    expect(shown()?.defaultPortrait).toBeNull();
    expect(store.tokenWrites).toBe(2);
  });

  test('with a portrait it may keep its own name and side', async () => {
    const { disguise, tokenOf } = setup();
    const own = { label: 'Orco', side: 'foe' };
    expect(await disguise('gm', own)).toEqual({ ok: false, error: 'invalid_request' });
    expect(await disguise('gm', { ...own, portrait: 'gente-minero' })).toMatchObject({ ok: true });
    expect(tokenOf(FOE)?.cover).toStrictEqual({ ...own, portrait: 'gente-minero' });
  });

  test('the answer holds every token as it was, and only the one disguised wears a cover', async () => {
    const { disguise } = setup();
    const reply = await disguise('gm');
    const shown = reply.ok
      ? reply.tokens.map(({ id, label, cover }) => ({ id, label, cover }))
      : [];
    expect(shown).toStrictEqual([
      { id: T1, label: 'Aldara', cover: null },
      { id: T2, label: 'Bran', cover: null },
      { id: FOE, label: 'Orco', cover: COVER },
      { id: HIDDEN_FOE, label: 'Sombra', cover: null },
    ]);
  });

  test('a neutral token is disguised as well, and a cover that shares only the name is a cover', async () => {
    const { store, disguise, tokenOf } = setup();
    const NEUTRAL = 'a0000000-0000-4000-8000-0000000000c1';
    store.board.tokens.push(
      boardToken({ id: NEUTRAL, side: 'neutral', ownerId: null, label: 'Cuervo', x: 7, y: 0 }),
    );
    expect(await disguise('gm', { tokenId: NEUTRAL, label: 'Piedra', side: 'foe' })).toMatchObject({
      ok: true,
    });
    expect(tokenOf(NEUTRAL)?.cover).toStrictEqual({ label: 'Piedra', side: 'foe', portrait: null });
    expect(await disguise('gm', { label: 'Orco', side: 'neutral' })).toMatchObject({ ok: true });
    expect(tokenOf(FOE)?.cover).toStrictEqual({ label: 'Orco', side: 'neutral', portrait: null });
  });

  test('a cover that changes only the side is a new cover, not the one it has', async () => {
    const { disguise, tokenOf } = setup();
    await disguise('gm');
    expect(await disguise('gm', { side: 'foe' })).toMatchObject({ ok: true, version: 9 });
    expect(tokenOf(FOE)?.cover).toStrictEqual({
      label: 'La posadera',
      side: 'foe',
      portrait: null,
    });
  });

  test('is refused for the party, scenery and a character, and for a cover that is what the token is', async () => {
    const { disguise, store } = setup();
    store.board.tokens.push(
      boardToken({
        id: 'a0000000-0000-4000-8000-0000000000b1',
        side: 'foe',
        ownerId: null,
        characterId: 'c1',
        x: 7,
        y: 7,
      }),
    );
    expect(await disguise('gm', { tokenId: T1 })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await disguise('gm', { tokenId: 'a0000000-0000-4000-8000-0000000000b1' })).toStrictEqual(
      { ok: false, error: 'invalid_request' },
    );
    expect(await disguise('gm', { label: 'Orco', side: 'foe' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await disguise('gm', { side: 'party' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await disguise('gm', { label: '  ' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(store.tokenWrites).toBe(0);
  });

  test('is refused for a token with copies and for a copy: it is the same illusion', async () => {
    const { store, disguise } = setup();
    const copy = createCopyHandler({ store, roles: store, visionFor, newId: NEW_ID });
    await copy('gm', { boardId: BOARD, tokenId: FOE, count: 1, version: 7 });
    expect(await disguise('gm')).toStrictEqual({ ok: false, error: 'token_linked' });
    expect(await disguise('gm', { tokenId: NEW_ID() })).toStrictEqual({
      ok: false,
      error: 'token_linked',
    });
  });

  test('a token that is disguised is not copied, and its name and side are not patched, but it may be hidden', async () => {
    const { store, disguise } = setup();
    await disguise('gm');
    const copy = createCopyHandler({ store, roles: store, visionFor, newId: NEW_ID });
    expect(await copy('gm', { boardId: BOARD, tokenId: FOE, count: 1, version: 8 })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    const patch = createPatchHandler({ store, roles: store, visionFor });
    expect(
      await patch('gm', { boardId: BOARD, tokenId: FOE, version: 8, label: 'Otro' }),
    ).toStrictEqual({ ok: false, error: 'token_linked' });
    expect(
      await patch('gm', { boardId: BOARD, tokenId: FOE, version: 8, side: 'neutral' }),
    ).toStrictEqual({ ok: false, error: 'token_linked' });
    expect(
      await patch('gm', { boardId: BOARD, tokenId: FOE, version: 8, hidden: true }),
    ).toMatchObject({ ok: true });
  });

  test('only the game master, on the version it saw', async () => {
    const { store, disguise } = setup();
    store.setRole('p1', 'player');
    expect(await disguise('p1')).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(await disguise('gm', {}, 3)).toStrictEqual({ ok: false, error: 'stale_version' });
    expect(await disguise('gm', { tokenId: 'a0000000-0000-4000-8000-0000000000ff' })).toStrictEqual(
      { ok: false, error: 'token_not_found' },
    );
    store.board.profileId = 'other';
    expect(await disguise('gm')).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test.each([
    ['stale', 'stale_version'],
    ['not_found', 'token_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a write that fails as %s answers %s', async (failure, error) => {
    const { store, disguise } = setup();
    store.failNextWrite(failure);
    expect(await disguise('gm')).toStrictEqual({ ok: false, error });
  });

  test('a disguised foe that is hidden stays hidden from the players, cover or not', async () => {
    const { store, disguise } = setup();
    await disguise('gm', { tokenId: HIDDEN_FOE });
    expect(tokensFor('player', store.board.tokens, null).map((token) => token.id)).not.toContain(
      HIDDEN_FOE,
    );
  });
});

describe('revealing a token', () => {
  test('shows the group what it is, and the secret is gone', async () => {
    const { store, disguise, reveal, tokenOf } = setup();
    await disguise('gm');
    expect(await reveal('gm')).toMatchObject({ ok: true, version: 9 });
    expect(tokenOf(FOE)).toMatchObject({ label: 'Orco', side: 'foe', cover: null });
    expect(
      tokensFor('player', store.board.tokens, null).find((token) => token.id === FOE)?.label,
    ).toBe('Orco');
  });

  test('the answer holds every token, and only the one revealed lost its cover', async () => {
    const { store, disguise, reveal } = setup();
    await disguise('gm');
    store.board.tokens.splice(
      3,
      1,
      boardToken({
        id: HIDDEN_FOE,
        side: 'foe',
        ownerId: null,
        label: 'Sombra',
        cover: { label: 'Piedra', side: 'neutral', portrait: null },
      }),
    );
    const reply = await reveal('gm');
    const shown = reply.ok
      ? reply.tokens.map(({ id, label, cover }) => ({ id, label, cover }))
      : [];
    expect(shown).toStrictEqual([
      { id: T1, label: 'Aldara', cover: null },
      { id: T2, label: 'Bran', cover: null },
      { id: FOE, label: 'Orco', cover: null },
      {
        id: HIDDEN_FOE,
        label: 'Sombra',
        cover: { label: 'Piedra', side: 'neutral', portrait: null },
      },
    ]);
  });

  test('has nothing to reveal in a token that wears no disguise, or that is not there', async () => {
    const { reveal } = setup();
    expect(await reveal('gm')).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(await reveal('gm', 'a0000000-0000-4000-8000-0000000000ff')).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
  });

  test('a request that is not one is refused and the disguise stays', async () => {
    const { store, disguise, tokenOf } = setup();
    await disguise('gm');
    const handler = createRevealHandler({ store, roles: store, visionFor });
    for (const body of [null, 'x', { boardId: BOARD, version: store.board.version }]) {
      expect(await handler('gm', body)).toStrictEqual({ ok: false, error: 'invalid_request' });
    }
    expect(tokenOf(FOE)?.cover).toStrictEqual(COVER);
  });

  test('only the game master, on the version it saw, and unknown rules are unavailable', async () => {
    const { store, disguise, reveal } = setup();
    await disguise('gm');
    store.setRole('p1', 'player');
    expect(await reveal('p1')).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(await reveal('gm', FOE, 3)).toStrictEqual({ ok: false, error: 'stale_version' });
    store.board.profileId = 'other';
    expect(await reveal('gm')).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test.each([
    ['stale', 'stale_version'],
    ['not_found', 'token_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a write that fails as %s answers %s', async (failure, error) => {
    const { store, disguise, reveal } = setup();
    await disguise('gm');
    store.failNextWrite(failure);
    expect(await reveal('gm')).toStrictEqual({ ok: false, error });
  });
});
