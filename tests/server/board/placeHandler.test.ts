import { describe, expect, test } from 'vitest';
import { createPlaceHandler } from '../../../src/server/board/placeHandler';
import { openMap } from '../../domain/board/moveFixtures';
import { BOARD, boardToken, FOE, T1, table, visionFor, walledAcross } from './boardFixtures';

const NEW = 'a9000000-0000-4000-8000-000000000001';
const DAN = 'd0000000-0000-4000-8000-000000000001';
const GM = 'd0000000-0000-4000-8000-000000000002';
const NEXT = 'a9000000-0000-4000-8000-000000000002';

function setup(deps: { store?: ReturnType<typeof table>; visionFor?: typeof visionFor } = {}) {
  const store = deps.store ?? table();
  const ids = [NEW, NEXT];
  const handle = createPlaceHandler({
    store,
    roles: store,
    visionFor: deps.visionFor ?? visionFor,
    ambientScripts: new Set(['guardia-de-ronda']),
    newId: () => ids.shift() as string,
  });
  const place = (user: string, token: Record<string, unknown> = {}, extra = {}) =>
    handle(user, {
      boardId: BOARD,
      version: 7,
      token: {
        label: ' Gárgola ',
        side: 'foe',
        category: 'medium',
        x: 3,
        y: 2,
        speedFeet: 20,
        hidden: true,
        ...token,
      },
      ...extra,
    });
  return { store, handle, place };
}

describe('placing a token', () => {
  test('the game master puts it on the board: the version moves and it is stored as the server made it', async () => {
    const { store, place } = setup();
    const reply = await place('gm');
    expect(reply).toMatchObject({ ok: true, version: 8, tokenId: NEW });
    expect(store.board.version).toBe(8);
    expect(store.board.tokens.at(-1)).toStrictEqual({
      id: NEW,
      side: 'foe',
      ownerId: null,
      characterId: null,
      x: 3,
      y: 2,
      size: 1,
      category: 'medium',
      label: 'Gárgola',
      ambientScript: null,
      speedFeet: 20,
      light: null,
      visibleToParty: true,
      hidden: true,
    });
  });

  test('the answer holds every token of the board, hidden ones too, the new one among them', async () => {
    const { place } = setup();
    const reply = await place('gm');
    expect(reply.ok && reply.tokens.map((token) => token.label)).toStrictEqual([
      'Aldara',
      'Bran',
      'Orco',
      'Sombra',
      'Gárgola',
    ]);
  });

  test('a background character is stored with the script it plays', async () => {
    const { store, place } = setup();
    const reply = await place('gm', { side: 'ambient', ambientScript: 'guardia-de-ronda' });
    expect(reply).toMatchObject({ ok: true });
    expect(store.board.tokens.at(-1)).toMatchObject({
      side: 'ambient',
      ambientScript: 'guardia-de-ronda',
    });
    expect(reply.ok && reply.tokens.at(-1)?.ambientScript).toBe('guardia-de-ronda');
  });

  test.each([
    ['a script the library does not know', { side: 'ambient', ambientScript: 'no-existe' }],
    ['a script on a token that is not ambient', { side: 'foe', ambientScript: 'guardia-de-ronda' }],
  ])('refuses %s and writes nothing', async (_, token) => {
    const { store, place } = setup();
    expect(await place('gm', token)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(store.tokenWrites).toBe(0);
  });

  test('the size comes from the category, not from the client', async () => {
    const { store, place } = setup();
    await place('gm', { category: 'huge', x: 0, y: 4, size: 1 });
    expect(store.board.tokens.at(-1)).toMatchObject({ size: 3, category: 'huge' });
  });

  test('a token of the party can have a player of the campaign as its owner', async () => {
    const { store, place } = setup();
    store.setRole(DAN, 'player');
    const reply = await place('gm', { side: 'party', ownerId: DAN, hidden: false });
    expect(reply).toMatchObject({ ok: true });
    expect(store.board.tokens.at(-1)).toMatchObject({ side: 'party', ownerId: DAN });
  });

  test('an owner who is the game master, or not in the campaign, is no player: nothing is written', async () => {
    const { store, place } = setup();
    store.setRole(GM, 'gm');
    for (const ownerId of [GM, DAN]) {
      expect(await place('gm', { side: 'party', ownerId, hidden: false })).toStrictEqual({
        ok: false,
        error: 'owner_not_player',
      });
    }
    expect(store.board.version).toBe(7);
    expect(store.tokenWrites).toBe(0);
  });

  test.each(['party', 'ambient'] as const)(
    'a token of the %s is stored as not seen: only the sight of the party says what is seen',
    async (side) => {
      const { store, place } = setup();
      const reply = await place('gm', { side, hidden: false });
      expect(reply).toMatchObject({ ok: true });
      expect(store.board.tokens.at(-1)?.visibleToParty).toBe(false);
      expect(reply.ok && reply.tokens.at(-1)?.visibleToParty).toBe(false);
    },
  );

  test('a token of the party cannot be placed hidden, as players always see it', async () => {
    const { store, place } = setup();
    expect(await place('gm', { side: 'party', hidden: true })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(store.tokenWrites).toBe(0);
  });

  test('a player, or a stranger, is told the board is not there and nothing is written', async () => {
    const { store, place } = setup();
    for (const user of ['u1', 'stranger']) {
      expect(await place(user)).toStrictEqual({ ok: false, error: 'board_not_found' });
    }
    expect(store.tokenWrites).toBe(0);
  });

  test('a board that is not there is not found', async () => {
    const { handle } = setup();
    const reply = await handle('gm', {
      boardId: 'b0000000-0000-4000-8000-0000000000aa',
      version: 7,
      token: {
        label: 'x',
        side: 'foe',
        category: 'medium',
        x: 0,
        y: 0,
        speedFeet: 30,
        hidden: false,
      },
    });
    expect(reply).toStrictEqual({ ok: false, error: 'board_not_found' });
  });

  test('a version other than the board is at is refused', async () => {
    const { store, place } = setup();
    expect(await place('gm', {}, { version: 6 })).toStrictEqual({
      ok: false,
      error: 'stale_version',
    });
    expect(store.tokenWrites).toBe(0);
  });

  test('a request that is not well formed is an invalid request', async () => {
    const { handle, place } = setup();
    expect(await place('gm', { label: ' ' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await handle('gm', null)).toStrictEqual({ ok: false, error: 'invalid_request' });
  });

  test('a token that does not lie wholly on the map is refused', async () => {
    const { store, place } = setup();
    for (const at of [
      { x: 8, y: 0 },
      { x: 0, y: 8 },
      { x: -1, y: 0 },
      { x: 0, y: -1 },
    ]) {
      expect(await place('gm', at)).toStrictEqual({ ok: false, error: 'out_of_bounds' });
    }
    expect(await place('gm', { category: 'large', x: 7, y: 0 })).toStrictEqual({
      ok: false,
      error: 'out_of_bounds',
    });
    expect(store.tokenWrites).toBe(0);
  });

  test('a token that fits against the edge is placed', async () => {
    const { place } = setup();
    expect(await place('gm', { category: 'large', x: 6, y: 0 })).toMatchObject({ ok: true });
  });

  test('a cell with a token on it is refused, hidden or not, and so is a square that covers one', async () => {
    const { store, place } = setup();
    const taken = [
      { x: 1, y: 1 },
      { x: 4, y: 6 },
      { x: 0, y: 0, category: 'large' },
      { x: 3, y: 3, category: 'large' },
    ];
    for (const at of taken) {
      expect(await place('gm', at)).toStrictEqual({ ok: false, error: 'cell_occupied' });
    }
    expect(store.tokenWrites).toBe(0);
  });

  test('a token beside another is placed, and the next one finds the cell taken', async () => {
    const { place } = setup();
    expect(await place('gm', { x: 2, y: 1 })).toMatchObject({ ok: true, tokenId: NEW });
    expect(await place('gm', { x: 2, y: 1 }, { version: 8 })).toStrictEqual({
      ok: false,
      error: 'cell_occupied',
    });
  });

  test('a board with all the tokens it holds takes no more, and one with a place left takes one', async () => {
    const crowd = (count: number) =>
      Array.from({ length: count }, (_, n) =>
        boardToken({
          id: `a8000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
          side: 'neutral',
          ownerId: null,
          x: n % 60,
          y: 10 + Math.floor(n / 60),
        }),
      );
    const full = setup({ store: table({ tokens: crowd(300) }, openMap(60, 60)) });
    expect(await full.place('gm')).toStrictEqual({ ok: false, error: 'board_full' });
    const almost = setup({ store: table({ tokens: crowd(299) }, openMap(60, 60)) });
    expect(await almost.place('gm')).toMatchObject({ ok: true });
  });

  test('a token the party sees from where it stands is seen, and one behind the wall is not', async () => {
    const { store, place } = setup({
      store: table({ tokens: [boardToken({ id: T1, x: 1, y: 1 })] }, walledAcross()),
    });
    const near = await place('gm', { x: 4, y: 1 });
    expect(near.ok && near.tokens.at(-1)?.visibleToParty).toBe(true);
    const far = await place('gm', { x: 4, y: 5 }, { version: 8 });
    expect(far.ok && far.tokens.at(-1)?.visibleToParty).toBe(false);
    expect(store.board.tokens.map((token) => token.visibleToParty)).toStrictEqual([
      false,
      true,
      false,
    ]);
  });

  test('a token of the party makes the party see what was out of its sight', async () => {
    const hidden = boardToken({ id: FOE, side: 'foe', ownerId: null, x: 4, y: 5, label: 'Orco' });
    const { store, place } = setup({
      store: table({ tokens: [boardToken({ id: T1, x: 1, y: 1 }), hidden] }, walledAcross()),
    });
    expect(store.board.tokens[1]?.visibleToParty).toBe(false);
    const reply = await place('gm', { side: 'party', x: 4, y: 4, hidden: false });
    expect(reply.ok && reply.tokens.find((token) => token.id === FOE)?.visibleToParty).toBe(true);
    expect(store.board.tokens[1]?.visibleToParty).toBe(true);
    expect(store.fog.bits.some((byte) => byte !== 0)).toBe(true);
  });

  test('a profile the server does not know is unavailable', async () => {
    const { store, place } = setup({ visionFor: () => null });
    expect(await place('gm')).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(store.tokenWrites).toBe(0);
  });

  test.each([
    ['stale', 'stale_version'],
    ['not_found', 'board_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a store that fails with %s answers %s', async (failure, error) => {
    const { store, place } = setup();
    store.failNextWrite(failure);
    expect(await place('gm')).toStrictEqual({ ok: false, error });
  });

  test('a store that is at its token limit answers a full board', async () => {
    const { store, place } = setup();
    store.failNextPlace('limit');
    expect(await place('gm')).toStrictEqual({ ok: false, error: 'board_full' });
  });

  test('the new token is not the one of the client: it asks for its own id each time', async () => {
    const { place } = setup();
    const first = await place('gm', { x: 2, y: 1 });
    const second = await place('gm', { x: 3, y: 1 }, { version: 8 });
    expect([first, second].map((reply) => reply.ok && reply.tokenId)).toStrictEqual([NEW, NEXT]);
  });
});
