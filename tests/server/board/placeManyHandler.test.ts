import { describe, expect, test } from 'vitest';
import { MAX_BOARD_TOKENS } from '../../../src/domain/board/BoardToken';
import { createPlaceManyHandler } from '../../../src/server/board/placeManyHandler';
import { openMap } from '../../domain/board/moveFixtures';
import { BOARD, boardToken, table, visionFor, walledAcross } from './boardFixtures';

const DAN = 'd0000000-0000-4000-8000-000000000001';

import { T1 as T1_ID, T2 as T2_ID } from './boardFixtures';

const NEW = (n: number) => `a9000000-0000-4000-8000-00000000000${n}`;

const foe = (overrides: Record<string, unknown> = {}) => ({
  label: ' Gárgola ',
  side: 'foe',
  category: 'medium',
  x: 3,
  y: 2,
  speedFeet: 20,
  hidden: true,
  ...overrides,
});

function setup(store = table()) {
  let next = 0;
  const handle = createPlaceManyHandler({
    store,
    roles: store,
    roster: store,
    bestiary: store,
    visionFor,
    ambientScripts: new Set(['guardia-de-ronda']),
    newId: () => NEW(++next),
  });
  const place = (user: string, tokens: unknown[] = [foe()], extra = {}) =>
    handle(user, { boardId: BOARD, version: 7, tokens, ...extra });
  return { store, handle, place };
}

describe('placing several tokens', () => {
  test('puts background characters with their scripts, and a script that is not known refuses the whole paste', async () => {
    const { store, place } = setup();
    const guard = foe({ side: 'ambient', ambientScript: 'guardia-de-ronda', hidden: false });
    expect(await place('gm', [guard, foe({ x: 6, y: 5 })])).toMatchObject({ ok: true });
    expect(store.board.tokens.slice(-2).map((token) => token.ambientScript)).toStrictEqual([
      'guardia-de-ronda',
      null,
    ]);
    const writes = store.tokenWrites;
    expect(
      await place('gm', [
        foe({ x: 6, y: 6 }),
        { ...guard, x: 1, y: 6, ambientScript: 'no-existe' },
      ]),
    ).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(store.tokenWrites).toBe(writes);
  });

  test('puts them all on the board in one write that moves the version once, stored as the server made them', async () => {
    const { store, place } = setup();
    const reply = await place('gm', [
      foe(),
      foe({ x: 5, y: 2, label: 'Troll', category: 'large' }),
    ]);
    expect(reply).toMatchObject({ ok: true, version: 8, tokenIds: [NEW(1), NEW(2)] });
    expect(store.board.version).toBe(8);
    expect(store.tokenWrites).toBe(1);
    expect(store.board.tokens.slice(-2)).toStrictEqual([
      boardToken({
        id: NEW(1),
        side: 'foe',
        ownerId: null,
        x: 3,
        y: 2,
        label: 'Gárgola',
        speedFeet: 20,
        visibleToParty: true,
        hidden: true,
      }),
      boardToken({
        id: NEW(2),
        side: 'foe',
        ownerId: null,
        x: 5,
        y: 2,
        size: 2,
        category: 'large',
        label: 'Troll',
        speedFeet: 20,
        visibleToParty: true,
        hidden: true,
      }),
    ]);
  });

  test('one that hides is as hard to notice as it was asked, and the others are not noticed at all', async () => {
    const { store, place } = setup();
    await place('gm', [foe({ noticeDc: 14 }), foe({ x: 5 })]);
    expect(store.board.tokens.slice(-2).map(({ noticeDc }) => noticeDc)).toStrictEqual([14, null]);
  });

  test('the answer holds every token of the board, the new ones last', async () => {
    const { place } = setup();
    const reply = await place('gm', [foe(), foe({ x: 5, label: 'Troll' })]);
    expect(reply.ok && reply.tokens.map((token) => token.label)).toStrictEqual([
      'Aldara',
      'Bran',
      'Orco',
      'Sombra',
      'Gárgola',
      'Troll',
    ]);
  });

  test('the sight is worked out once with all of them there: the fog clears for every foe the party sees', async () => {
    const { store, place } = setup(
      table({}, { ...openMap(8, 8), fog: true, ambientLight: 'bright' }),
    );
    await place('gm', [
      foe({ x: 2, y: 1, hidden: false }),
      foe({ x: 1, y: 3, hidden: false }),
      foe({ x: 3, y: 1, hidden: false }),
    ]);
    expect(store.board.tokens.slice(-3).map((token) => token.visibleToParty)).toStrictEqual([
      true,
      true,
      true,
    ]);
    expect(store.fog.bits.some((byte) => byte !== 0)).toBe(true);
  });

  test('a token of the party takes a player as its owner, who need only be a player once', async () => {
    const { store, place } = setup();
    store.setRole(DAN, 'player');
    const party = { side: 'party', ownerId: DAN, hidden: false };
    const reply = await place('gm', [
      foe({ ...party, x: 0 }),
      foe({ ...party, x: 7, label: 'Copia' }),
    ]);
    expect(reply).toMatchObject({ ok: true });
    expect(store.board.tokens.slice(-2).map((token) => token.ownerId)).toStrictEqual([DAN, DAN]);
  });

  test('an owner who is no player of the campaign refuses them all', async () => {
    const { store, place } = setup();
    expect(
      await place('gm', [foe(), foe({ side: 'party', ownerId: DAN, hidden: false })]),
    ).toStrictEqual({
      ok: false,
      error: 'owner_not_player',
    });
    expect(store.tokenWrites).toBe(0);
  });

  test('one token off the map refuses all of them and writes nothing', async () => {
    const { store, place } = setup();
    expect(await place('gm', [foe(), foe({ x: 8 })])).toStrictEqual({
      ok: false,
      error: 'out_of_bounds',
    });
    expect(store.tokenWrites).toBe(0);
    expect(store.board.version).toBe(7);
  });

  test('a token on one of the board, or on another of the batch, refuses all of them', async () => {
    const { store, place } = setup();
    expect(await place('gm', [foe(), foe({ x: 1, y: 1 })])).toStrictEqual({
      ok: false,
      error: 'cell_occupied',
    });
    expect(
      await place('gm', [foe(), foe({ x: 3, y: 3, category: 'large' }), foe({ x: 4, y: 3 })]),
    ).toStrictEqual({
      ok: false,
      error: 'cell_occupied',
    });
    expect(store.tokenWrites).toBe(0);
  });

  test('two tokens of the batch on the same free cell refuse them all, whatever the board holds there', async () => {
    const { store, place } = setup();
    expect(await place('gm', [foe({ x: 7, y: 0 }), foe({ x: 7, y: 0 })])).toStrictEqual({
      ok: false,
      error: 'cell_occupied',
    });
    expect(store.tokenWrites).toBe(0);
  });

  test('a token a cut is taking away is not in the way, and one that is not named still is', async () => {
    const { store, place } = setup();
    const taken = { x: 1, y: 1 };
    expect(await place('gm', [foe(taken)])).toStrictEqual({ ok: false, error: 'cell_occupied' });
    expect(await place('gm', [foe(taken)], { ignoring: [T2_ID] })).toStrictEqual({
      ok: false,
      error: 'cell_occupied',
    });
    expect(store.tokenWrites).toBe(0);
    expect(await place('gm', [foe(taken)], { ignoring: [T1_ID] })).toMatchObject({ ok: true });
    expect(store.tokenWrites).toBe(1);
  });

  test('a board with no room for all of them takes none, but holds as many as fit exactly', async () => {
    const full = table();
    const filler = Array.from({ length: MAX_BOARD_TOKENS - full.board.tokens.length - 1 }, (_, n) =>
      boardToken({ id: `e0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, x: 7, y: 7 }),
    );
    full.board.tokens.push(...filler);
    const { store, place } = setup(full);
    expect(await place('gm', [foe(), foe({ x: 5 })])).toStrictEqual({
      ok: false,
      error: 'board_full',
    });
    expect(store.tokenWrites).toBe(0);
    expect(await place('gm', [foe()])).toMatchObject({ ok: true });
    expect(store.board.tokens).toHaveLength(MAX_BOARD_TOKENS);
  });

  test('the limit of the database, met in the write, refuses them all too', async () => {
    const { store, place } = setup();
    store.failNextPlace('limit');
    expect(await place('gm')).toStrictEqual({ ok: false, error: 'board_full' });
  });

  test.each([
    ['stale', 'stale_version'],
    ['not_found', 'board_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a write that fails as %s is %s', async (failure, error) => {
    const { store, place } = setup();
    store.failNextWrite(failure);
    expect(await place('gm')).toStrictEqual({ ok: false, error });
  });

  test('a player, or a stranger, is told the board is not there and nothing is written', async () => {
    const { store, place } = setup();
    for (const user of ['u1', 'stranger']) {
      expect(await place(user)).toStrictEqual({ ok: false, error: 'board_not_found' });
    }
    expect(store.tokenWrites).toBe(0);
  });

  test('a version other than the board is at is refused', async () => {
    const { place } = setup();
    expect(await place('gm', [foe()], { version: 6 })).toStrictEqual({
      ok: false,
      error: 'stale_version',
    });
  });

  test('a request that is not well formed is an invalid request', async () => {
    const { handle, place } = setup();
    expect(await place('gm', [])).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(await handle('gm', null)).toStrictEqual({ ok: false, error: 'invalid_request' });
  });

  test('a profile the server does not know is unavailable', async () => {
    const store = table({ profileId: 'house' });
    const { place } = setup(store);
    expect(await place('gm')).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test("walls do not matter: the ground is the game master's to choose", async () => {
    const { place } = setup(table({}, walledAcross()));
    expect(await place('gm', [foe({ x: 0, y: 0 }), foe({ x: 7, y: 7 })])).toMatchObject({
      ok: true,
    });
  });
});

describe('placing characters of the cast together', () => {
  const ALDARA = 'a1000000-0000-4000-8000-000000000001';
  const MULA = 'a1000000-0000-4000-8000-000000000002';
  const DAN = 'd0000000-0000-4000-8000-000000000001';
  const sheet = (characterId: string, name: string) => ({
    characterId,
    name,
    ownerId: DAN,
    traits: { category: 'medium' as const, speedFeet: 30, darkvisionFeet: 120 },
    portraitAssetId: null,
    defaultPortrait: null,
  });

  function cast() {
    const made = setup();
    made.store.setRole(DAN, 'player');
    made.store.cast = [sheet(ALDARA, 'Aldara'), sheet(MULA, 'Mula')];
    return made;
  }

  test('puts several characters and made-up tokens on in one write', async () => {
    const { store, place } = cast();
    const reply = await place('gm', [
      { characterId: ALDARA, x: 3, y: 2 },
      foe({ x: 5, y: 2 }),
      { characterId: MULA, x: 3, y: 4 },
    ]);
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(store.tokenWrites).toBe(1);
    expect(
      store.board.tokens.slice(-3).map((t) => [t.label, t.characterId, t.darkvisionFeet]),
    ).toStrictEqual([
      ['Aldara', ALDARA, 120],
      ['Gárgola', null, 0],
      ['Mula', MULA, 120],
    ]);
  });

  test('refuses the same character twice in one request, and writes nothing', async () => {
    const { store, place } = cast();
    expect(
      await place('gm', [
        { characterId: ALDARA, x: 3, y: 2 },
        { characterId: ALDARA, x: 5, y: 2 },
      ]),
    ).toStrictEqual({ ok: false, error: 'character_on_board' });
    expect(store.tokenWrites).toBe(0);
  });

  test('a character standing on a token that a cut takes away is not on the board yet', async () => {
    const { store, place } = cast();
    store.board.tokens.push(boardToken({ id: NEW(9), characterId: ALDARA, x: 7, y: 7 }));
    const reply = await place('gm', [{ characterId: ALDARA, x: 3, y: 2 }], {
      ignoring: [NEW(9)],
    });
    expect(reply).toMatchObject({ ok: true });
  });

  test('a character not cast refuses the whole request', async () => {
    const { store, place } = cast();
    expect(
      await place('gm', [
        foe(),
        { characterId: 'a1000000-0000-4000-8000-0000000000ff', x: 1, y: 3 },
      ]),
    ).toStrictEqual({ ok: false, error: 'character_not_cast' });
    expect(store.tokenWrites).toBe(0);
  });
});

describe('the hit points of the creatures placed together', () => {
  test('each creature of the bestiary starts with its average, and the rest with none', async () => {
    const { store, place } = setup();
    store.averages.set('gargoyle', 67);
    store.averages.set('goblin', 10);
    await place('gm', [
      foe({ monsterId: 'gargoyle' }),
      foe({ monsterId: 'goblin', x: 5, y: 2 }),
      foe({ monsterId: 'unknown', x: 6, y: 2 }),
      foe({ x: 7, y: 2 }),
    ]);
    expect(
      store.board.tokens.slice(-4).map(({ hpCurrent, hpMax }) => [hpCurrent, hpMax]),
    ).toStrictEqual([
      [67, 67],
      [10, 10],
      [null, null],
      [null, null],
    ]);
  });
});
