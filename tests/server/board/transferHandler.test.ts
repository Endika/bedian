import { describe, expect, test } from 'vitest';
import { MAX_BOARD_TOKENS } from '../../../src/domain/board/BoardToken';
import { isExplored } from '../../../src/domain/board/fog/FogMemory';
import type { Light } from '../../../src/domain/board/GridMap';
import type { LoadedBoard, Transfer, TransferResult } from '../../../src/server/board/ports';
import { createTransferHandler } from '../../../src/server/board/transferHandler';
import { galleryMap } from '../../domain/board/galleryMap';
import { openMap } from '../../domain/board/moveFixtures';
import { boardToken, visionFor } from './boardFixtures';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const FROM = 'b0000000-0000-4000-8000-0000000000f1';
const TO = 'b0000000-0000-4000-8000-0000000000e2';
const OTHER = 'b0000000-0000-4000-8000-0000000000d3';
const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const light = (lightId: string, tokenId: string | null): Light => ({
  id: lightId,
  x: 1,
  y: 1,
  brightFeet: 20,
  dimFeet: 20,
  color: '#ffcc00',
  flicker: 'torch',
  tokenId,
});

const loaded = (boardId: string, overrides: Partial<LoadedBoard> = {}): LoadedBoard => ({
  id: boardId,
  campaignId: CAMPAIGN,
  profileId: 'srd-5.2',
  version: 4,
  active: false,
  map: { ...openMap(10, 10), fog: false },
  tokens: [],
  ...overrides,
});

type World = {
  boards?: LoadedBoard[];
  holding?: string[];
  role?: 'gm' | 'player' | null;
  write?: TransferResult;
};

function stores(world: World, written: Transfer[], loads: string[]) {
  return {
    async load(boardId: string) {
      loads.push(boardId);
      return world.boards?.find((board) => board.id === boardId) ?? null;
    },
    async transferTokens(transfer: Transfer): Promise<TransferResult> {
      written.push(transfer);
      return world.write ?? { ok: true as const, fromVersion: 5, toVersion: 5 };
    },
  };
}

function setup(world: World) {
  const written: Transfer[] = [];
  const loads: string[] = [];
  const asked: [string, string][] = [];
  let lights = 0;
  const handle = createTransferHandler({
    store: stores(world, written, loads) as never,
    roles: { roleOf: async () => (world.role === undefined ? 'gm' : world.role) },
    parties: {
      holdingParty: async (campaign, except) => {
        asked.push([campaign, except]);
        return world.holding ?? [FROM];
      },
    },
    visionFor,
    newId: () => `f0000000-0000-4000-8000-${String(++lights).padStart(12, '0')}`,
  });
  return {
    written,
    loads,
    asked,
    run: (body: unknown = { boardId: TO, version: 4 }) => handle('gm', body),
  };
}

const group = [
  boardToken({ id: id(1), x: 1, y: 1, label: 'Aldara', ownerId: 'u1', characterId: 'ch1' }),
  boardToken({
    id: id(2),
    x: 2,
    y: 1,
    label: 'Bran',
    ownerId: 'u2',
    size: 2,
    category: 'large',
    darkvisionFeet: 60,
    light: { bright: 20 },
    hidden: true,
  }),
];

const origin = (overrides: Partial<LoadedBoard> = {}) =>
  loaded(FROM, {
    tokens: [
      ...group,
      boardToken({ id: id(3), side: 'foe', ownerId: null, x: 8, y: 8, label: 'Orco' }),
    ],
    ...overrides,
  });

describe('taking the party to another board', () => {
  test('moves every token of the party, keeping them whole, around the centre of the new map', async () => {
    const { run, written, asked, loads } = setup({ boards: [origin(), loaded(TO)] });
    expect(await run()).toStrictEqual({
      ok: true,
      fromBoardId: FROM,
      moved: 2,
      elsewhere: 0,
      version: 5,
    });
    expect(asked).toStrictEqual([[CAMPAIGN, TO]]);
    expect(loads).toStrictEqual([TO, FROM]);
    expect(written).toHaveLength(1);
    const [transfer] = written as [Transfer];
    expect(transfer.from.sight.seen).toStrictEqual([id(3)]);
    expect(transfer.from).toMatchObject({ boardId: FROM, version: 4, whole: null });
    expect(transfer.to).toMatchObject({ boardId: TO, version: 4, whole: null });
    expect(transfer.moves).toStrictEqual([
      { id: id(1), x: 3, y: 4 },
      { id: id(2), x: 4, y: 4 },
    ]);
  });

  test('puts the party on the floor of a map with rock, in one region, whatever the old formation', async () => {
    const scattered = origin({
      tokens: [
        boardToken({ id: id(1), x: 0, y: 0, label: 'Aldara', ownerId: 'u1', characterId: 'ch1' }),
        boardToken({ id: id(2), x: 0, y: 5, label: 'Bran', ownerId: 'u2' }),
        boardToken({ id: id(3), x: 0, y: 6, label: 'Cira', ownerId: 'u3' }),
      ],
    });
    const { run, written } = setup({
      boards: [scattered, loaded(TO, { map: { ...galleryMap(), fog: false } })],
    });
    expect(await run()).toMatchObject({ ok: true, moved: 3 });
    expect((written[0] as Transfer).moves).toStrictEqual([
      { id: id(1), x: 18, y: 3 },
      { id: id(2), x: 18, y: 4 },
      { id: id(3), x: 17, y: 4 },
    ]);
  });

  test('says there is no room when the new map has no ground for the party', async () => {
    const solid = {
      ...openMap(10, 10),
      fog: false,
      terrain: openMap(10, 10).terrain.map(() => 'impassable' as const),
    };
    const { run, written } = setup({ boards: [origin(), loaded(TO, { map: solid })] });
    expect(await run()).toStrictEqual({ ok: false, error: 'no_room' });
    expect(written).toStrictEqual([]);
  });

  test('is for the game master of the campaign: anyone else is told the board is not there', async () => {
    const { run, written } = setup({ boards: [origin(), loaded(TO)], role: 'player' });
    expect(await run()).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(written).toStrictEqual([]);
  });

  test('refuses a request that is not a board and a version', async () => {
    const { run } = setup({ boards: [origin(), loaded(TO)] });
    expect(await run({ boardId: 'nope', version: 4 })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  test('refuses a version other than the one the caller saw', async () => {
    const { run, written } = setup({ boards: [origin(), loaded(TO)] });
    expect(await run({ boardId: TO, version: 3 })).toStrictEqual({
      ok: false,
      error: 'stale_version',
    });
    expect(written).toStrictEqual([]);
  });

  test('refuses a profile the server does not know', async () => {
    const { run } = setup({ boards: [origin(), loaded(TO, { profileId: 'house' })] });
    expect(await run()).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test.each([
    ['no board holds the party', { holding: [] as string[], boards: [origin(), loaded(TO)] }],
    ['the board that holds it is gone', { boards: [loaded(TO)] }],
    [
      'the board that holds it has nothing of the party left',
      { boards: [origin({ tokens: [] }), loaded(TO)] },
    ],
  ])('says there is no party to take when %s', async (_, world) => {
    const { run, written } = setup(world);
    expect(await run()).toStrictEqual({ ok: false, error: 'no_party' });
    expect(written).toStrictEqual([]);
  });

  test('loads no board when none holds the party', async () => {
    const { run, loads } = setup({ holding: [], boards: [origin(), loaded(TO)] });
    await run();
    expect(loads).toStrictEqual([TO]);
  });

  test('takes the party from the board that was touched last, whatever the table plays on', async () => {
    const elsewhere = loaded(OTHER, { tokens: [boardToken({ id: id(9), x: 0, y: 0 })] });
    const { run, written } = setup({
      holding: [OTHER, FROM],
      boards: [elsewhere, origin(), loaded(TO)],
    });
    expect(await run()).toMatchObject({ ok: true, fromBoardId: OTHER, moved: 1 });
    expect((written[0] as Transfer).from.boardId).toBe(OTHER);
  });

  test('moves the light a token carries along with it, to the new map, and takes it off the old', async () => {
    const lit = origin({
      map: {
        ...openMap(10, 10),
        fog: false,
        lights: [light('l1', id(2)), light('l2', null), light('l3', id(3))],
      },
    });
    const { run, written } = setup({
      boards: [
        lit,
        loaded(TO, { map: { ...openMap(10, 10), fog: false, lights: [light('l1', null)] } }),
      ],
    });
    expect(await run()).toMatchObject({ ok: true });
    const [transfer] = written as [Transfer];
    expect(transfer.from.whole?.lights.map(({ id: lightId }) => lightId)).toStrictEqual([
      'l2',
      'l3',
    ]);
    expect(transfer.to.whole?.lights).toStrictEqual([
      light('l1', null),
      { ...light('l1', id(2)), id: 'f0000000-0000-4000-8000-000000000001', x: 4, y: 4 },
    ]);
  });

  test('keeps the id of a light that no light of the new map has', async () => {
    const lit = origin({
      map: { ...openMap(10, 10), fog: false, lights: [light('l1', id(2))] },
    });
    const { run, written } = setup({ boards: [lit, loaded(TO)] });
    await run();
    expect((written[0] as Transfer).to.whole?.lights).toStrictEqual([
      { ...light('l1', id(2)), x: 4, y: 4 },
    ]);
  });

  test('takes nothing off the new board, the placeholders a library map brought included, and goes around them', async () => {
    const mark = boardToken({ id: id(20), ownerId: null, x: 4, y: 4, label: 'Inicio' });
    const markCopy = boardToken({ id: id(21), ownerId: null, x: 6, y: 5, copyOf: id(20) });
    const { run, written } = setup({
      boards: [origin(), loaded(TO, { tokens: [mark, markCopy] })],
    });
    expect(await run()).toMatchObject({ ok: true, moved: 2 });
    const [transfer] = written as [Transfer];
    expect(transfer.moves.map(({ id: moved }) => moved)).toStrictEqual([id(1), id(2)]);
    expect(transfer.moves.some(({ x, y }) => x === 4 && y === 4)).toBe(false);
  });

  test('keeps the foes, the scenery and the characters the new map already has, and goes around them', async () => {
    const target = loaded(TO, {
      tokens: [
        boardToken({ id: id(30), side: 'foe', ownerId: null, x: 3, y: 4 }),
        boardToken({ id: id(31), characterId: 'ch9', x: 4, y: 4 }),
      ],
    });
    const { run, written } = setup({ boards: [origin(), target] });
    expect(await run()).toMatchObject({ ok: true });
    const [transfer] = written as [Transfer];
    const cells = new Set(transfer.moves.map(({ x, y }) => `${x},${y}`));
    expect(cells.has('3,4')).toBe(false);
    expect(cells.has('4,4')).toBe(false);
  });

  test('refuses a character that is already on the new board', async () => {
    const target = loaded(TO, {
      tokens: [boardToken({ id: id(32), characterId: 'ch1', x: 0, y: 0 })],
    });
    const { run, written } = setup({ boards: [origin(), target] });
    expect(await run()).toStrictEqual({ ok: false, error: 'character_on_board' });
    expect(written).toStrictEqual([]);
  });

  test('takes the copies of the party with it and leaves those of a token that stays', async () => {
    const withCopies = origin({
      tokens: [
        ...group,
        boardToken({ id: id(4), copyOf: id(1), x: 3, y: 3 }),
        boardToken({ id: id(5), side: 'foe', ownerId: null, x: 8, y: 8 }),
        boardToken({ id: id(6), side: 'foe', ownerId: null, x: 8, y: 7, copyOf: id(5) }),
      ],
    });
    const { run, written } = setup({ boards: [withCopies, loaded(TO)] });
    expect(await run()).toMatchObject({ ok: true, moved: 3 });
    const [transfer] = written as [Transfer];
    expect(transfer.moves.map(({ id: moved }) => moved)).toStrictEqual([id(1), id(2), id(4)]);
  });

  test('refuses a board that would hold more tokens than a board may', async () => {
    const crowd = (count: number) =>
      Array.from({ length: count }, (_, n) =>
        boardToken({ id: id(100 + n), side: 'foe', ownerId: null, x: 0, y: 0 }),
      );
    const full = setup({ boards: [origin(), loaded(TO, { tokens: crowd(MAX_BOARD_TOKENS - 1) })] });
    expect(await full.run()).toStrictEqual({ ok: false, error: 'board_full' });
    expect(full.written).toStrictEqual([]);
    const exact = setup({
      boards: [origin(), loaded(TO, { tokens: crowd(MAX_BOARD_TOKENS - 2) })],
    });
    expect(await exact.run()).toMatchObject({ ok: true, moved: 2 });
  });

  test('says there is no room when the new map cannot hold the party', async () => {
    const tiny = loaded(TO, { map: { ...openMap(1, 1), fog: false } });
    const { run, written } = setup({ boards: [origin(), tiny] });
    expect(await run()).toStrictEqual({ ok: false, error: 'no_room' });
    expect(written).toStrictEqual([]);
  });

  test('works out what the party sees of each board after the move', async () => {
    const watched = loaded(TO, {
      map: { ...openMap(10, 10), fog: true },
      tokens: [boardToken({ id: id(40), side: 'foe', ownerId: null, x: 5, y: 6, label: 'Rata' })],
    });
    const { run, written } = setup({
      boards: [origin({ map: { ...openMap(10, 10), fog: true } }), watched],
    });
    await run();
    const [transfer] = written as [Transfer];
    expect(transfer.to.sight.seen).toStrictEqual([id(40)]);
    const there = (x: number, y: number) => isExplored(transfer.to.sight.explored, y * 10 + x);
    expect([there(3, 4), there(4, 5)]).toStrictEqual([true, true]);
    expect(transfer.from.sight.seen).toStrictEqual([]);
    const left = (x: number, y: number) => isExplored(transfer.from.sight.explored, y * 10 + x);
    expect([left(1, 1), left(8, 8)]).toStrictEqual([false, false]);
  });

  test('names the board the group is on, and takes the party from it, whatever else holds some', async () => {
    const named = loaded(OTHER, {
      tokens: [boardToken({ id: id(9), x: 0, y: 0, ownerId: 'u9' })],
    });
    const { run, written } = setup({
      holding: [FROM, OTHER],
      boards: [origin(), named, loaded(TO)],
    });
    expect(await run({ boardId: TO, version: 4, fromBoardId: OTHER })).toStrictEqual({
      ok: true,
      fromBoardId: OTHER,
      moved: 1,
      elsewhere: 1,
      version: 5,
    });
    expect((written[0] as Transfer).from.boardId).toBe(OTHER);
  });

  test.each([
    ['one of another campaign', (board: LoadedBoard) => ({ ...board, campaignId: 'x' })],
    [
      'one that holds only placeholders',
      (board: LoadedBoard) => ({
        ...board,
        tokens: board.tokens.map((token) => ({ ...token, ownerId: null, characterId: null })),
      }),
    ],
    ['itself the new board', null],
    ['one that is gone', undefined],
  ])(
    'does not trust a named board that is %s, and looks for the party instead',
    async (_name, change) => {
      const claimed = change ? change(origin({ id: OTHER })) : undefined;
      const boards = [origin(), loaded(TO), ...(claimed ? [claimed] : [])];
      const { run } = setup({ boards });
      const from = change === null ? TO : OTHER;
      expect(await run({ boardId: TO, version: 4, fromBoardId: from })).toMatchObject({
        ok: true,
        fromBoardId: FROM,
      });
    },
  );

  test('takes the party from a named board that holds a character with no owner', async () => {
    const named = loaded(OTHER, {
      tokens: [boardToken({ id: id(9), x: 0, y: 0, ownerId: null, characterId: 'ch9' })],
    });
    const { run } = setup({ boards: [origin(), named, loaded(TO)] });
    expect(await run({ boardId: TO, version: 4, fromBoardId: OTHER })).toMatchObject({
      ok: true,
      fromBoardId: OTHER,
      moved: 1,
    });
  });

  test('takes the party from a named board that mixes real party tokens and placeholders', async () => {
    const named = loaded(OTHER, {
      tokens: [
        boardToken({ id: id(8), x: 0, y: 0, ownerId: null }),
        boardToken({ id: id(9), x: 1, y: 0, ownerId: 'u9' }),
      ],
    });
    const { run } = setup({ boards: [origin(), named, loaded(TO)] });
    expect(await run({ boardId: TO, version: 4, fromBoardId: OTHER })).toMatchObject({
      ok: true,
      fromBoardId: OTHER,
      moved: 2,
    });
  });

  test('never takes the party from the new board itself, even if named and holding real tokens', async () => {
    const target = loaded(TO, { tokens: [boardToken({ id: id(9), x: 0, y: 0, ownerId: 'u9' })] });
    const { run } = setup({ boards: [origin(), target] });
    expect(await run({ boardId: TO, version: 4, fromBoardId: TO })).toMatchObject({
      ok: true,
      fromBoardId: FROM,
    });
  });

  test('says how many other boards still hold some of the party', async () => {
    const { run } = setup({
      holding: [FROM, OTHER, 'b0000000-0000-4000-8000-0000000000c4'],
      boards: [origin(), loaded(TO)],
    });
    expect(await run()).toMatchObject({ ok: true, fromBoardId: FROM, elsewhere: 2 });
  });

  test('refuses a named board that is no uuid', async () => {
    const { run } = setup({ boards: [origin(), loaded(TO)] });
    expect(await run({ boardId: TO, version: 4, fromBoardId: 'x' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  test('puts the light a token carries on the cell it arrives at', async () => {
    const lit = origin({ map: { ...openMap(10, 10), fog: false, lights: [light('l9', id(2))] } });
    const { run, written } = setup({ boards: [lit, loaded(TO)] });
    await run();
    expect((written[0] as Transfer).to.whole?.lights[0]).toMatchObject({ x: 4, y: 4 });
  });

  test('leaves the source map alone when only the new map has lights', async () => {
    const lit = loaded(TO, {
      map: { ...openMap(10, 10), fog: false, lights: [light('l1', null)] },
    });
    const { run, written } = setup({ boards: [origin(), lit] });
    await run();
    const [transfer] = written as [Transfer];
    expect(transfer.from.whole).toBeNull();
    expect(transfer.to.whole).toBeNull();
  });

  test.each([
    ['stale', 'stale_version'],
    ['not_found', 'token_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('tells a failed write (%s) as %s', async (error, answer) => {
    const { run } = setup({ boards: [origin(), loaded(TO)], write: { ok: false, error } });
    expect(await run()).toStrictEqual({ ok: false, error: answer });
  });
});
