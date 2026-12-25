import { describe, expect, test } from 'vitest';
import { MAX_BOARD_TOKENS } from '../../../src/domain/board/BoardToken';
import { isExplored } from '../../../src/domain/board/fog/FogMemory';
import type { GridMap, Light, Zone } from '../../../src/domain/board/GridMap';
import type { LoadedBoard, Transfer, TransferResult } from '../../../src/server/board/ports';
import { createTransferHandler } from '../../../src/server/board/transferHandler';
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
  test('brings along the people of the story that are named, with their copies, and never a foe', async () => {
    const people = [
      boardToken({ id: id(4), side: 'neutral', ownerId: null, x: 3, y: 3, label: 'Mara' }),
      boardToken({ id: id(5), side: 'neutral', ownerId: null, x: 4, y: 3, copyOf: id(4) }),
      boardToken({ id: id(6), side: 'neutral', ownerId: null, x: 5, y: 3, label: 'Tomás' }),
    ];
    const board = origin();
    const from = { ...board, tokens: [...board.tokens, ...people] };
    const { run, written } = setup({ boards: [from, loaded(TO)] });
    const companionIds = [id(3), id(4)];
    expect(await run({ boardId: TO, version: 4, companionIds })).toMatchObject({ moved: 4 });
    expect(written[0]?.moves.map((move) => move.id)).toStrictEqual([id(1), id(2), id(4), id(5)]);
  });

  test('leaves behind whoever is on the new board already, and only them', async () => {
    const mara = { side: 'neutral', ownerId: null, label: 'Mara' } as const;
    const board = origin();
    const from = {
      ...board,
      tokens: [
        ...board.tokens,
        boardToken({ ...mara, id: id(4), x: 3, y: 3 }),
        boardToken({ ...mara, id: id(5), x: 4, y: 3, label: 'Tomás' }),
      ],
    };
    const others = [
      boardToken({ ...mara, id: id(8), x: 1, y: 1 }),
      boardToken({ ...mara, id: id(9), x: 2, y: 1, side: 'foe', label: 'Tomás' }),
    ];
    const { run, written } = setup({ boards: [from, loaded(TO, { tokens: others })] });
    await run({ boardId: TO, version: 4, companionIds: [id(4), id(5)] });
    expect(written[0]?.moves.map((move) => move.id)).toStrictEqual([id(1), id(2), id(5)]);
  });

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
    expect(transfer.from).toMatchObject({ boardId: FROM, version: 4 });
    expect(transfer.to).toMatchObject({
      boardId: TO,
      version: 4,
      whole: { passages: [{ to: FROM, x: 3, y: 4 }] },
    });
    expect(transfer.moves).toStrictEqual([
      { id: id(1), x: 3, y: 4 },
      { id: id(2), x: 4, y: 4 },
    ]);
  });

  test('remembers on both maps where the first of the party left and arrived, not a placeholder nor a companion', async () => {
    const tokens = [
      boardToken({ id: id(8), x: 7, y: 7, ownerId: null, characterId: null }),
      ...group,
    ];
    const { run, written } = setup({ boards: [origin({ tokens }), loaded(TO)] });
    await run();
    const [{ from, to, moves }] = written as [Transfer];
    expect(from.whole?.passages).toStrictEqual([{ to: TO, x: 1, y: 1 }]);
    const { x, y } = moves.find((move) => move.id === id(1)) as { x: number; y: number };
    expect(to.whole?.passages).toStrictEqual([{ to: FROM, x, y }]);
  });

  test('comes in by the way that joins the two maps, which stays where it is', async () => {
    const passages = [
      { to: 'another', x: 1, y: 8 },
      { to: FROM, x: 6, y: 2 },
    ];
    const map = { ...openMap(10, 10), fog: false, passages };
    const { run, written } = setup({ boards: [origin(), loaded(TO, { map })] });
    await run();
    expect(written[0]?.moves).toStrictEqual([
      { id: id(1), x: 5, y: 1 },
      { id: id(2), x: 6, y: 1 },
    ]);
    expect(written[0]?.to.whole?.passages).toStrictEqual(passages);
  });

  test('comes to a map it knows from another by the side that faces it, and to a new one by its entrance', async () => {
    const hall: Zone = {
      id: 'hall',
      kind: 'area',
      name: 'Plaza',
      dc: null,
      skillId: null,
      cells: Array.from({ length: 100 }, (_, index) => index),
    };
    const map = { ...openMap(10, 10), fog: false, zones: [hall] };
    const arrive = async (to: GridMap) => {
      const { run, written } = setup({ boards: [origin(), loaded(TO, { map: to })] });
      await run();
      return written[0]?.moves[0];
    };
    expect(await arrive(map)).toMatchObject({ y: 8 });
    const known = { ...map, passages: [{ to: 'another', x: 1, y: 8 }] };
    expect(await arrive(known)).toMatchObject({ x: 7 });
  });

  test('arrives together when the party was scattered over the old map', async () => {
    const tokens = [
      boardToken({ id: id(1), x: 0, y: 0, characterId: 'ch1' }),
      boardToken({ id: id(2), x: 9, y: 9, ownerId: 'u2', characterId: 'ch2' }),
    ];
    const { run, written } = setup({ boards: [origin({ tokens }), loaded(TO)] });
    await run();
    expect(written[0]?.moves).toStrictEqual([
      { id: id(1), x: 4, y: 4 },
      { id: id(2), x: 5, y: 4 },
    ]);
  });

  test('refuses a profile the server does not know', async () => {
    const { run } = setup({ boards: [origin(), loaded(TO, { profileId: 'house' })] });
    expect(await run()).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test.each([
    ['no board holds the party', { holding: [] as string[], boards: [origin(), loaded(TO)] }],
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

  test('refuses a character that is already on the new board', async () => {
    const target = loaded(TO, {
      tokens: [boardToken({ id: id(32), characterId: 'ch1', x: 0, y: 0 })],
    });
    const { run, written } = setup({ boards: [origin(), target] });
    expect(await run()).toStrictEqual({ ok: false, error: 'character_on_board' });
    expect(written).toStrictEqual([]);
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
    [
      'one that holds only placeholders',
      (board: LoadedBoard) => ({
        ...board,
        tokens: board.tokens.map((token) => ({ ...token, ownerId: null, characterId: null })),
      }),
    ],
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

  test('refuses a named board that is no uuid', async () => {
    const { run } = setup({ boards: [origin(), loaded(TO)] });
    expect(await run({ boardId: TO, version: 4, fromBoardId: 'x' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  test.each([['not_found', 'token_not_found']] as const)(
    'tells a failed write (%s) as %s',
    async (error, answer) => {
      const { run } = setup({ boards: [origin(), loaded(TO)], write: { ok: false, error } });
      expect(await run()).toStrictEqual({ ok: false, error: answer });
    },
  );
});
