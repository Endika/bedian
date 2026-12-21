import { describe, expect, test } from 'vitest';
import { MAX_BOARD_TOKENS } from '../../../src/domain/board/BoardToken';
import { createGatherHandler } from '../../../src/server/board/gatherHandler';
import type { CastCharacter } from '../../../src/server/board/ports';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { BOARD, boardToken, table, visionFor } from './boardFixtures';

const NEW = (n: number) => `a9000000-0000-4000-8000-00000000000${n}`;
const CHARACTER = (n: number) => `e0000000-0000-4000-8000-00000000000${n}`;

const sheet = (n: number, overrides: Partial<CastCharacter> = {}): CastCharacter => ({
  characterId: CHARACTER(n),
  name: `Hero ${n}`,
  ownerId: 'u1',
  traits: { category: 'medium', speedFeet: 30, darkvisionFeet: 60 },
  portraitAssetId: null,
  defaultPortrait: null,
  ...overrides,
});

function setup(
  unplaced: string[],
  cast: CastCharacter[] = [],
  tokens = [] as never[],
  map = { ...openMap(10, 10), fog: false },
) {
  const store = table({ tokens, map });
  store.cast.push(...cast);
  const asked: string[] = [];
  let next = 0;
  const handle = createGatherHandler({
    store,
    roles: store,
    roster: store,
    bestiary: store,
    placement: {
      unplacedIn: async (campaignId) => {
        asked.push(campaignId);
        return unplaced;
      },
    },
    visionFor,
    newId: () => NEW(++next),
  });
  const gather = (user = 'gm', body: unknown = { boardId: BOARD, version: 7 }) =>
    handle(user, body);
  return { store, asked, gather };
}

describe('gathering the party that is on no board', () => {
  test('puts each character around the centre of the map, as the sheet and the seat say, in one write', async () => {
    const { store, asked, gather } = setup(
      [CHARACTER(1), CHARACTER(2), CHARACTER(3)],
      [sheet(1), sheet(2, { ownerId: 'u2', name: 'Bran' }), sheet(3, { ownerId: 'gm' })],
    );
    expect(await gather()).toStrictEqual({ ok: true, version: 8, placed: 3 });
    expect(asked).toStrictEqual([store.board.campaignId]);
    expect(store.tokenWrites).toBe(1);
    expect(
      store.board.tokens.map(({ id, label, ownerId, characterId, x, y, darkvisionFeet }) => ({
        id,
        label,
        ownerId,
        characterId,
        x,
        y,
        darkvisionFeet,
      })),
    ).toStrictEqual([
      {
        id: NEW(1),
        label: 'Hero 1',
        ownerId: 'u1',
        characterId: CHARACTER(1),
        x: 4,
        y: 4,
        darkvisionFeet: 60,
      },
      {
        id: NEW(2),
        label: 'Bran',
        ownerId: 'u2',
        characterId: CHARACTER(2),
        x: 5,
        y: 4,
        darkvisionFeet: 60,
      },
      {
        id: NEW(3),
        label: 'Hero 3',
        ownerId: 'gm',
        characterId: CHARACTER(3),
        x: 4,
        y: 5,
        darkvisionFeet: 60,
      },
    ]);
  });

  test('leaves the tokens already on the board where they are and stands clear of them', async () => {
    const standing = boardToken({ id: NEW(9), ownerId: null, side: 'foe', x: 4, y: 4 });
    const { store, gather } = setup([CHARACTER(1)], [sheet(1)], [standing] as never[]);
    expect(await gather()).toStrictEqual({ ok: true, version: 8, placed: 1 });
    expect(store.board.tokens.map(({ id, x, y }) => ({ id, x, y }))).toStrictEqual([
      { id: NEW(9), x: 4, y: 4 },
      { id: NEW(1), x: 4, y: 3 },
    ]);
  });

  test('spaces a party with a big character by the biggest footprint', async () => {
    const { store, gather } = setup(
      [CHARACTER(1), CHARACTER(2)],
      [sheet(1, { traits: { category: 'large', speedFeet: 30, darkvisionFeet: 0 } }), sheet(2)],
    );
    expect(await gather()).toMatchObject({ ok: true, placed: 2 });
    expect(store.board.tokens.map(({ x, y }) => [x, y])).toStrictEqual([
      [3, 4],
      [5, 4],
    ]);
  });

  test('starts a new row of a party below the biggest footprint', async () => {
    const { store, gather } = setup(
      [CHARACTER(1), CHARACTER(2), CHARACTER(3)],
      [
        sheet(1, { traits: { category: 'large', speedFeet: 30, darkvisionFeet: 0 } }),
        sheet(2),
        sheet(3),
      ],
    );
    expect(await gather()).toMatchObject({ ok: true, placed: 3 });
    expect(store.board.tokens.map(({ x, y }) => [x, y])).toStrictEqual([
      [3, 3],
      [5, 3],
      [3, 5],
    ]);
  });

  test('works out what the party sees with the characters that arrive', async () => {
    const { store, gather } = setup([CHARACTER(1)], [sheet(1)], [], {
      ...openMap(10, 10),
      fog: true,
      ambientLight: 'bright',
    });
    expect(await gather()).toMatchObject({ ok: true, placed: 1 });
    expect(store.fog.bits.some((byte) => byte !== 0)).toBe(true);
  });

  test('is told when nobody is left to bring, and writes nothing', async () => {
    const { store, gather } = setup([]);
    expect(await gather()).toStrictEqual({ ok: false, error: 'nobody_to_gather' });
    expect(store.tokenWrites).toBe(0);
    expect(store.board.version).toBe(7);
  });

  test('refuses all of them when a sheet cannot be read', async () => {
    const { store, gather } = setup([CHARACTER(1), CHARACTER(2)], [sheet(1)]);
    expect(await gather()).toStrictEqual({ ok: false, error: 'character_not_cast' });
    expect(store.tokenWrites).toBe(0);
  });

  test('is told when there is no ground for all of them in one place', async () => {
    let map = { ...openMap(3, 1), fog: false };
    map = withEdge(map, { x: 0, y: 0 }, { x: 1, y: 0 }, { kind: 'wall' });
    map = withEdge(map, { x: 1, y: 0 }, { x: 2, y: 0 }, { kind: 'wall' });
    const { store, gather } = setup([CHARACTER(1), CHARACTER(2)], [sheet(1), sheet(2)]);
    store.board.map = map;
    expect(await gather()).toStrictEqual({ ok: false, error: 'no_room' });
    expect(store.tokenWrites).toBe(0);
  });

  test('is told when the board has no room for more tokens', async () => {
    const crowd = Array.from({ length: MAX_BOARD_TOKENS }, (_, n) =>
      boardToken({
        id: `a1000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
        x: n % 10,
        y: Math.floor(n / 10),
      }),
    );
    const { store, gather } = setup([CHARACTER(1)], [sheet(1)], crowd as never[]);
    store.board.map = { ...openMap(20, 20), fog: false };
    expect(await gather()).toStrictEqual({ ok: false, error: 'board_full' });
    expect(store.tokenWrites).toBe(0);
  });

  test('says the version is stale, and writes nothing, when the board moved', async () => {
    const { store, gather } = setup([CHARACTER(1)], [sheet(1)]);
    expect(await gather('gm', { boardId: BOARD, version: 6 })).toStrictEqual({
      ok: false,
      error: 'stale_version',
    });
    expect(store.tokenWrites).toBe(0);
  });

  test('says the version is stale when the board moves between the read and the write', async () => {
    const { store, gather } = setup([CHARACTER(1)], [sheet(1)]);
    store.failNextPlace('stale');
    expect(await gather()).toStrictEqual({ ok: false, error: 'stale_version' });
  });

  test('is only for the game master of the campaign: anyone else is told the board is not there', async () => {
    const { store, asked, gather } = setup([CHARACTER(1)], [sheet(1)]);
    for (const user of ['u1', 'stranger']) {
      expect(await gather(user)).toStrictEqual({ ok: false, error: 'board_not_found' });
    }
    expect(asked).toStrictEqual([]);
    expect(store.tokenWrites).toBe(0);
  });

  test.each([null, {}, { boardId: 'x', version: 7 }, { boardId: BOARD, version: -1 }])(
    'refuses a body that is not a board and a version: %j',
    async (body) => {
      expect(await setup([CHARACTER(1)]).gather('gm', body)).toStrictEqual({
        ok: false,
        error: 'invalid_request',
      });
    },
  );

  test('is unavailable for a rule profile the server does not know', async () => {
    const { store, gather } = setup([CHARACTER(1)], [sheet(1)]);
    store.board.profileId = 'unknown';
    expect(await gather()).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test('refuses an owner that does not sit at the table', async () => {
    const { store, gather } = setup([CHARACTER(1)], [sheet(1, { ownerId: 'stranger' })]);
    expect(await gather()).toStrictEqual({ ok: false, error: 'owner_not_player' });
    expect(store.tokenWrites).toBe(0);
  });
});
