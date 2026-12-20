import { afterEach, describe, expect, test, vi } from 'vitest';
import type { GridMap, Zone } from '../../../src/domain/board/GridMap';
import * as noticing from '../../../src/domain/board/secrets/noticeAlong';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdPerception } from '../../../src/domain/mechanics/srd/srdPerception';
import {
  createMoveCore,
  createMoveHandler,
  type NoticeDeps,
} from '../../../src/server/board/moveHandler';
import type { CombatTurns, SkillBonusSource, StoredMark } from '../../../src/server/board/ports';
import { createSecretsHandler } from '../../../src/server/board/secretsHandler';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { BOARD, board, boardToken, FOE, T1, T2, visionFor } from './boardFixtures';

const movementFor = (profileId: string) => (profileId === 'srd-5.2' ? srdMovement : null);

const zone = (id: string, cells: number[], overrides: Partial<Zone> = {}): Zone => ({
  id,
  kind: 'trap',
  name: id,
  dc: 10,
  skillId: null,
  cells,
  ...overrides,
});

/** An 8 by 8 map in daylight: the cell (x, y) is the index `y * 8 + x`. */
const lit = (zones: Zone[], overrides: Partial<GridMap> = {}): GridMap => ({
  ...openMap(8, 8),
  fog: false,
  ambientLight: 'bright',
  zones,
  ...overrides,
});

const at = (x: number, y: number) => y * 8 + x;

function setup({
  zones = [zone('losa', [at(3, 1)])],
  map = lit(zones),
  bonus = 2,
  notice = true,
  tokens = undefined as ReturnType<typeof boardToken>[] | undefined,
  turns = undefined as CombatTurns | undefined,
} = {}) {
  const store = createFakeBoardStore(board(tokens ? { tokens } : {}, map));
  store.setRole('u1', 'player');
  store.setRole('u2', 'player');
  store.setRole('gm', 'gm');
  const reads: string[] = [];
  const skills: SkillBonusSource = {
    of: async (profile, { characterId, monsterId }) => {
      reads.push(`${profile}:${characterId}:${monsterId}`);
      return new Map([['perception', bonus]]);
    },
  };
  const deps: NoticeDeps = {
    perceptionFor: (id) => (id === 'srd-5.2' ? srdPerception : null),
    skills,
  };
  const make = {
    store,
    roles: store,
    movementFor,
    visionFor,
    ...(turns && { turns }),
    ...(notice && { notice: deps }),
  };
  const core = createMoveCore(make);
  const handler = createMoveHandler(make);
  const body = (tokenId: string, cells: [number, number][], extra = {}) => ({
    boardId: BOARD,
    tokenId,
    path: cells.map(([x, y]) => ({ x, y })),
    version: 7,
    ...extra,
  });
  return { store, reads, core, handler, body, deps };
}

afterEach(() => vi.restoreAllMocks());

describe('a token of the party that walks', () => {
  test('notices what lies near its path and has the marks written with the move', async () => {
    const { store, core, body, reads } = setup();
    const reply = await core('u1', body(T1, [[2, 1]]));
    expect(reply).toMatchObject({
      ok: true,
      noticed: [{ zoneId: 'losa', score: 12, dc: 10, found: true, at: { x: 1, y: 1 } }],
    });
    expect(store.markWrites).toStrictEqual([[{ zoneId: 'losa', score: 12, dc: 10 }]]);
    expect(store.marks).toStrictEqual([
      { zoneId: 'losa', tokenId: T1, score: 12, dc: 10, found: true },
    ]);
    expect(reads).toStrictEqual(['srd-5.2:null:null']);
  });

  test('is answered to a browser without a word of it', async () => {
    const { handler, core, body } = setup();
    const answer = await handler('u1', body(T1, [[2, 1]]));
    expect(Object.keys(answer)).toStrictEqual(['ok', 'version', 'cost', 'tokens']);
    const outcome = await setup().core('u1', body(T1, [[2, 1]]));
    expect(outcome.ok && Object.keys(outcome)).toStrictEqual([
      'ok',
      'version',
      'cost',
      'tokens',
      'noticed',
      'stopped',
    ]);
    expect(core).toBeTypeOf('function');
  });

  test('notices from the cell it leaves, from every cell of the path and with the whole of its footprint', async () => {
    const departure = setup({ zones: [zone('aqui', [at(0, 1)])] });
    expect(await departure.core('u1', body1(departure))).toMatchObject({
      noticed: [{ zoneId: 'aqui', at: { x: 1, y: 1 } }],
    });
    const middle = setup({ zones: [zone('medio', [at(4, 3)])] });
    const path: [number, number][] = [
      [2, 1],
      [3, 2],
      [4, 1],
    ];
    const reply = await middle.core('u1', middle.body(T1, path));
    expect(reply).toMatchObject({ noticed: [{ zoneId: 'medio', at: { x: 3, y: 2 } }] });
    const big = setup({
      zones: [zone('lado', [at(5, 2)])],
      tokens: [boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1, size: 2, category: 'large' })],
    });
    expect(await big.core('u1', big.body(T1, [[2, 1]]))).toMatchObject({
      noticed: [{ zoneId: 'lado', at: { x: 2, y: 1 } }],
    });
  });

  test('notices as the board stood before the move: the tokens where they were', async () => {
    const { core, body } = setup();
    const spy = vi.spyOn(noticing, 'noticeAlong');
    await core('u1', body(T1, [[2, 1]]));
    const [map, path, noticer] = spy.mock.calls[0] as Parameters<typeof noticing.noticeAlong>;
    expect(map.tokens.find((token) => token.id === T1)).toMatchObject({ x: 1, y: 1 });
    expect(path).toStrictEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ]);
    expect(noticer).toMatchObject({
      size: 1,
      senses: { darkvisionFeet: 0 },
      conditions: [],
      exhaustion: 0,
    });
  });

  test('looks with the senses and the state of the token', async () => {
    const dark = setup({
      zones: [zone('z', [at(3, 1)])],
      map: lit([zone('z', [at(3, 1)])], { ambientLight: 'dim' }),
      tokens: [
        boardToken({
          id: T1,
          ownerId: 'u1',
          x: 1,
          y: 1,
          darkvisionFeet: 30,
          conditions: ['poisoned'],
          exhaustion: 1,
        }),
      ],
    });
    const spy = vi.spyOn(noticing, 'noticeAlong');
    const reply = await dark.core('u1', dark.body(T1, [[2, 1]]));
    expect(spy.mock.calls[0]?.[2]).toMatchObject({
      senses: { darkvisionFeet: 30 },
      conditions: ['poisoned'],
      exhaustion: 1,
    });
    expect(reply).toMatchObject({ noticed: [{ score: 10 + 2 - 5 - 2 }] });
  });

  test('keeps a mark whose score is 0 or less when it has none yet', async () => {
    const worn = setup({
      tokens: [boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1, exhaustion: 6 })],
    });
    expect(await worn.core('u1', worn.body(T1, [[2, 1]]))).toMatchObject({
      noticed: [{ score: 0, found: false }],
    });
    expect(worn.store.markWrites).toStrictEqual([[{ zoneId: 'losa', score: 0, dc: 10 }]]);
  });

  test('keeps only what is better than what the token had noticed of the zone', async () => {
    const stored = (score: number, tokenId = T1): StoredMark => ({
      zoneId: 'losa',
      tokenId,
      score,
      dc: 10,
      found: score >= 10,
    });
    for (const [kept, written] of [
      [[stored(12)], []],
      [[stored(13)], []],
      [[stored(11)], [{ zoneId: 'losa', score: 12, dc: 10 }]],
      [[stored(99, T2)], [{ zoneId: 'losa', score: 12, dc: 10 }]],
      [[], [{ zoneId: 'losa', score: 12, dc: 10 }]],
    ] as const) {
      const { store, core, body } = setup();
      store.marks = [...kept];
      const reply = await core('u1', body(T1, [[2, 1]]));
      expect(store.markWrites).toStrictEqual([written]);
      expect(reply).toMatchObject({ noticed: [{ zoneId: 'losa', score: 12 }] });
    }
  });

  test('still reads the sheet and the marks, and writes none, when nothing on the map asks for a check', async () => {
    const zones = [
      zone('mudo', [at(3, 1)], { dc: null }),
      zone('aviso', [at(3, 1)], { kind: 'trigger' }),
      zone('sala', [at(3, 1)], { kind: 'area' }),
    ];
    const { store, core, body, reads } = setup({ zones });
    const spy = vi.spyOn(noticing, 'noticeAlong');
    const marksOf = vi.spyOn(store, 'marksOf');
    expect(await core('u1', body(T1, [[2, 1]]))).toMatchObject({ ok: true, noticed: [] });
    expect(spy).not.toHaveBeenCalled();
    expect(reads).toHaveLength(1);
    expect(marksOf).toHaveBeenCalledTimes(1);
    expect(store.markWrites).toStrictEqual([[]]);
  });

  test('moves anyway, and notices nothing this time, when the sheet cannot be read', async () => {
    const { store, core, body, deps } = setup();
    deps.skills.of = async () => {
      throw new Error('sheet unreadable');
    };
    const reply = await core('u1', body(T1, [[2, 1]]));
    expect(reply).toMatchObject({ ok: true, version: 8, noticed: [] });
    expect(store.markWrites).toStrictEqual([undefined]);
    expect(store.marks).toStrictEqual([]);
    expect(store.board.tokens[0]).toMatchObject({ x: 2, y: 1 });
  });

  test('moves anyway, and notices nothing this time, when the marks cannot be read', async () => {
    const { store, core, body } = setup();
    store.failNextMarks();
    const reply = await core('u1', body(T1, [[2, 1]]));
    expect(reply).toMatchObject({ ok: true, version: 8, noticed: [] });
    expect(store.markWrites).toStrictEqual([undefined]);
  });

  test('notices nothing without the means to, for a profile that has no perception', async () => {
    const without = setup({ notice: false });
    expect(await without.core('u1', without.body(T1, [[2, 1]]))).toMatchObject({ noticed: [] });
    expect(without.store.markWrites).toStrictEqual([undefined]);
    expect(without.reads).toStrictEqual([]);
    const unknown = setup();
    unknown.deps.perceptionFor = () => null;
    await unknown.core('u1', unknown.body(T1, [[2, 1]]));
    expect(unknown.store.markWrites).toStrictEqual([undefined]);
    expect(unknown.reads).toStrictEqual([]);
  });
});

const body1 = (s: ReturnType<typeof setup>) => s.body(T1, [[2, 1]]);

describe('a token that is not of the party', () => {
  test('a foe moved by the game master reads nothing and notices nothing', async () => {
    const { store, core, body, reads } = setup();
    const marksOf = vi.spyOn(store, 'marksOf');
    expect(await core('gm', body(FOE, [[4, 3]]))).toMatchObject({ ok: true, noticed: [] });
    expect(store.markWrites).toStrictEqual([undefined]);
    expect(reads).toStrictEqual([]);
    expect(marksOf).not.toHaveBeenCalled();
  });

  test('neither does a copy of a token of the party', async () => {
    const copy = 'a0000000-0000-4000-8000-0000000000c1';
    const { store, core, body, reads } = setup({
      tokens: [
        boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1 }),
        boardToken({ id: copy, ownerId: null, copyOf: T1, x: 1, y: 3 }),
      ],
    });
    expect(await core('gm', body(copy, [[2, 3]]))).toMatchObject({ ok: true, noticed: [] });
    expect(store.markWrites).toStrictEqual([undefined]);
    expect(reads).toStrictEqual([]);
  });
});

describe('every way of moving', () => {
  test('the game master moves a token of the party and it notices as well', async () => {
    const { store, core, body } = setup();
    expect(await core('gm', body(T1, [[2, 1]]))).toMatchObject({ noticed: [{ zoneId: 'losa' }] });
    expect(store.marks).toHaveLength(1);
  });

  test('a free move puts it on the last cell, and it notices from where it left and where it stands', async () => {
    const { store, core, body } = setup({
      zones: [zone('aqui', [at(0, 1)]), zone('alli', [at(7, 3)])],
    });
    const spy = vi.spyOn(noticing, 'noticeAlong');
    const reply = await core('gm', body(T1, [[6, 3]], { free: true }));
    expect(reply).toMatchObject({
      ok: true,
      cost: 0,
      noticed: [
        { zoneId: 'aqui', at: { x: 1, y: 1 } },
        { zoneId: 'alli', at: { x: 6, y: 3 } },
      ],
    });
    expect(spy.mock.calls[0]?.[1]).toStrictEqual([
      { x: 1, y: 1 },
      { x: 6, y: 3 },
    ]);
    expect(store.markWrites[0]).toHaveLength(2);
  });

  test('in a combat it spends the feet of the turn with the same write', async () => {
    const turns: CombatTurns = {
      standing: async () => ({
        kind: 'turn',
        combatId: 'k1',
        round: 2,
        position: 3,
        remainingFeet: 30,
        prone: false,
      }),
    };
    const { store, core, body } = setup({ turns });
    expect(await core('u1', body(T1, [[2, 1]]))).toMatchObject({ ok: true, noticed: [{}] });
    expect(store.spends).toStrictEqual([{ combatId: 'k1', round: 2, position: 3, feet: 5 }]);
    expect(store.markWrites).toStrictEqual([[{ zoneId: 'losa', score: 12, dc: 10 }]]);
  });
});

describe('a move that does not happen', () => {
  test.each([
    ['one that is refused', 'u1', T1, [[1, 7]], 7],
    ['one of a token that is not the person’s', 'u1', T2, [[6, 5]], 7],
    ['one on a version that has gone by', 'u1', T1, [[2, 1]], 6],
  ] as const)(
    '%s leaves nothing noticed, and reads nothing',
    async (_, user, token, cells, version) => {
      const { store, core, body, reads } = setup();
      const reply = await core(user, {
        ...body(token, cells as unknown as [number, number][]),
        version,
      });
      expect(reply.ok).toBe(false);
      expect(store.markWrites).toStrictEqual([]);
      expect(store.marks).toStrictEqual([]);
      expect(reads).toStrictEqual([]);
    },
  );

  test('one that is written on a board that has changed meanwhile is an error, with nothing noticed', async () => {
    const { store, core, body } = setup();
    store.failNextWrite('stale');
    expect(await core('u1', body(T1, [[2, 1]]))).toStrictEqual({
      ok: false,
      error: 'stale_version',
    });
    expect(store.marks).toStrictEqual([]);
  });
});

describe('a secret that was not noticed', () => {
  test('leaves the same answer, the same version, the same sight and the same secrets for the player as a map without one', async () => {
    const quiet = setup({ zones: [] });
    const secret = setup({ zones: [zone('losa', [at(3, 1)], { dc: 20 })] });
    const walk = [
      [2, 1],
      [3, 2],
    ] as [number, number][];
    const [a, b] = [
      await quiet.handler('u1', quiet.body(T1, walk)),
      await secret.handler('u1', secret.body(T1, walk)),
    ];
    expect(b).toStrictEqual(a);
    expect(secret.store.marks).toHaveLength(1);
    expect(secret.store.marks[0]).toMatchObject({ found: false });
    expect(secret.store.board.version).toBe(quiet.store.board.version);
    expect(secret.store.board.tokens).toStrictEqual(quiet.store.board.tokens);
    expect(secret.store.fog).toStrictEqual(quiet.store.fog);
    expect(secret.store.tokenWrites).toBe(quiet.store.tokenWrites);
    const asked = (s: ReturnType<typeof setup>) =>
      createSecretsHandler({ store: s.store, roles: s.store, seats: s.store })('u1', {
        boardId: BOARD,
        viewer: 'party',
      });
    expect(await asked(secret)).toStrictEqual(await asked(quiet));
  });
});

describe('a clue that was not noticed', () => {
  const clue = (sense: 'sight' | 'sound' | 'smell') => ({
    text: 'Palabras secretas',
    sense,
    feet: 20,
  });

  test.each(['sight', 'sound', 'smell'] as const)(
    'by %s leaves the same answer, version, writes and secrets for the player as a map without it',
    async (sense) => {
      const quiet = setup({ zones: [] });
      const hidden = setup({ zones: [zone('losa', [at(3, 1)], { dc: 20, clue: clue(sense) })] });
      const walk = [
        [2, 1],
        [3, 2],
      ] as [number, number][];
      const [a, b] = [
        await quiet.handler('u1', quiet.body(T1, walk)),
        await hidden.handler('u1', hidden.body(T1, walk)),
      ];
      expect(b).toStrictEqual(a);
      expect(JSON.stringify(b)).not.toContain('Palabras');
      expect(hidden.store.marks[0]).toMatchObject({ found: false });
      expect(hidden.store.board.version).toBe(quiet.store.board.version);
      expect(hidden.store.board.tokens).toStrictEqual(quiet.store.board.tokens);
      expect(hidden.store.fog).toStrictEqual(quiet.store.fog);
      expect(hidden.store.tokenWrites).toBe(quiet.store.tokenWrites);
      const asked = (s: ReturnType<typeof setup>) =>
        createSecretsHandler({ store: s.store, roles: s.store, seats: s.store })('u1', {
          boardId: BOARD,
          viewer: 'party',
        });
      expect(await asked(hidden)).toStrictEqual(await asked(quiet));
    },
  );

  test('and one that was, is told to the player as its words and sense alone', async () => {
    const dark = lit([zone('losa', [at(3, 1)], { dc: 10, clue: clue('sound') })], {
      ambientLight: 'dark',
    });
    const { handler, body, store } = setup({ map: dark });
    await handler('u1', body(T1, [[2, 1]]));
    expect(store.marks[0]).toMatchObject({ zoneId: 'losa', found: true });
    const reply = await createSecretsHandler({ store, roles: store, seats: store })('u1', {
      boardId: BOARD,
      viewer: 'party',
    });
    expect(reply).toMatchObject({
      view: 'found',
      zones: [
        {
          id: 'losa',
          kind: 'trap',
          cells: [at(3, 1)],
          clue: { text: 'Palabras secretas', sense: 'sound' },
        },
      ],
    });
    expect(JSON.stringify(reply)).not.toContain('feet');
  });
});
