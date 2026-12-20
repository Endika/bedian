import { describe, expect, test } from 'vitest';
import { edgeAt } from '../../../src/domain/board/doors';
import { verticalIndex } from '../../../src/domain/board/edges';
import type { Edge, GridMap, Zone } from '../../../src/domain/board/GridMap';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdPerception } from '../../../src/domain/mechanics/srd/srdPerception';
import { createMoveCore, createMoveHandler } from '../../../src/server/board/moveHandler';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { BOARD, board, boardToken, FOE, T1, T2, visionFor } from './boardFixtures';

const at = (x: number, y: number) => y * 8 + x;
const DOOR = { axis: 'vertical', index: verticalIndex(8, 4, 1) } as const;

const zone = (kind: Zone['kind'], overrides: Partial<Zone> = {}): Zone => ({
  id: 'losa',
  kind,
  name: 'La losa',
  dc: 10,
  skillId: null,
  cells: [at(3, 1)],
  ...overrides,
});

/** An 8 by 8 map in daylight with `edge` between (3,1) and (4,1). */
const lit = (zones: Zone[], edge: Edge | null): GridMap => {
  const map: GridMap = { ...openMap(8, 8), fog: false, ambientLight: 'bright', zones };
  return edge ? withEdge(map, { x: 3, y: 1 }, { x: 4, y: 1 }, edge) : map;
};

function setup({
  zones = [zone('secret')],
  edge = { kind: 'secretDoor', state: 'closed' } as Edge | null,
  bonus = 2,
  map = lit(zones, edge),
  tokens = undefined as ReturnType<typeof boardToken>[] | undefined,
} = {}) {
  const store = createFakeBoardStore(board(tokens ? { tokens } : {}, map));
  store.setRole('u1', 'player');
  store.setRole('u2', 'player');
  store.setRole('gm', 'gm');
  const make = {
    store,
    roles: store,
    movementFor: (id: string) => (id === 'srd-5.2' ? srdMovement : null),
    visionFor,
    notice: {
      perceptionFor: (id: string) => (id === 'srd-5.2' ? srdPerception : null),
      skills: { of: async () => new Map([['perception', bonus]]) },
    },
  };
  const body = (tokenId: string, cells: [number, number][], extra = {}) => ({
    boardId: BOARD,
    tokenId,
    path: cells.map(([x, y]) => ({ x, y })),
    version: 7,
    ...extra,
  });
  return { store, core: createMoveCore(make), handler: createMoveHandler(make), body };
}

describe('a token of the party that finds a secret zone', () => {
  test('reveals the secret door that touches it as a closed door for everyone, with the move', async () => {
    const { store, handler, body } = setup();
    const reply = await handler('u1', body(T1, [[2, 1]]));
    expect(reply).toMatchObject({ ok: true });
    expect(store.board.tokens.find((token) => token.id === T1)).toMatchObject({ x: 2, y: 1 });
    expect(edgeAt(store.board.map, DOOR)).toStrictEqual({ kind: 'door', state: 'closed' });
    expect(edgeAt(store.shown as GridMap, DOOR)).toStrictEqual({ kind: 'door', state: 'closed' });
    expect(store.doorWrites).toBe(1);
    expect(store.markWrites).toStrictEqual([[{ zoneId: 'losa', score: 12, dc: 10 }]]);
    expect(store.board.map.zones).toHaveLength(1);
    expect((store.shown as GridMap).zones).toStrictEqual([]);
  });

  test('moves the version past the move, and says nothing else of it to the browser', async () => {
    const found = setup();
    const quiet = setup({ edge: null });
    const withDoor = await found.handler('u1', found.body(T1, [[2, 1]]));
    const without = await quiet.handler('u1', quiet.body(T1, [[2, 1]]));
    expect(withDoor.ok && without.ok && withDoor.version > without.version).toBe(true);
    expect(Object.keys(withDoor)).toStrictEqual(['ok', 'version', 'cost', 'tokens']);
    const outcome = await setup().core('u1', found.body(T1, [[2, 1]]));
    expect(outcome.ok && Object.keys(outcome)).toStrictEqual([
      'ok',
      'version',
      'cost',
      'tokens',
      'noticed',
      'stopped',
    ]);
  });

  test('keeps an open secret door open and a locked one locked', async () => {
    for (const state of ['open', 'locked'] as const) {
      const { store, core, body } = setup({ edge: { kind: 'secretDoor', state } });
      await core('u1', body(T1, [[2, 1]]));
      expect(edgeAt(store.board.map, DOOR)).toStrictEqual({ kind: 'door', state });
    }
  });

  test('works the sight out with the door revealed: a foe beyond a door that is open is now seen', async () => {
    const wall = (map: GridMap) =>
      [0, 2, 3, 4, 5, 6, 7].reduce(
        (walled, y) => withEdge(walled, { x: 3, y }, { x: 4, y }, { kind: 'wall' }),
        { ...map, fog: true },
      );
    const tokens = [
      boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1 }),
      boardToken({ id: FOE, side: 'foe', ownerId: null, x: 5, y: 1, visibleToParty: false }),
    ];
    const open = setup({
      tokens,
      map: wall(lit([zone('secret')], { kind: 'secretDoor', state: 'open' })),
    });
    await open.core('u1', open.body(T1, [[2, 1]]));
    expect(open.store.board.tokens.find((token) => token.id === FOE)?.visibleToParty).toBe(true);
    const missed = setup({
      tokens,
      bonus: -5,
      map: wall(lit([zone('secret')], { kind: 'secretDoor', state: 'open' })),
    });
    await missed.core('u1', missed.body(T1, [[2, 1]]));
    expect(missed.store.board.tokens.find((token) => token.id === FOE)?.visibleToParty).toBe(false);
  });

  test('reveals it for a move of the game master that does not walk, as for any other', async () => {
    const { store, core, body } = setup();
    await core('gm', body(T1, [[2, 1]], { free: true }));
    expect(edgeAt(store.board.map, DOOR)?.kind).toBe('door');
  });

  test('is refused a path through the door: the walk is judged with the door shut', async () => {
    const { store, core, body } = setup();
    const reply = await core(
      'u1',
      body(T1, [
        [2, 1],
        [3, 1],
        [4, 1],
      ]),
    );
    expect(reply).toMatchObject({ ok: false, error: 'move_refused' });
    expect(store.doorWrites).toBe(0);
    expect(edgeAt(store.board.map, DOOR)?.kind).toBe('secretDoor');
    const walked = await core(
      'u1',
      body(T1, [
        [2, 1],
        [3, 1],
      ]),
    );
    expect(walked).toMatchObject({ ok: true });
    expect(edgeAt(store.board.map, DOOR)?.kind).toBe('door');
  });

  test('reveals it once when two find it at once: the second finds the board changed and writes nothing', async () => {
    const { store, handler, body } = setup({
      tokens: [
        boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1 }),
        boardToken({ id: T2, ownerId: 'u2', x: 1, y: 2 }),
      ],
    });
    const [first, second] = await Promise.all([
      handler('u1', body(T1, [[2, 1]])),
      handler('u2', body(T2, [[2, 2]])),
    ]);
    expect([first.ok, second.ok]).toStrictEqual([true, false]);
    expect(second).toStrictEqual({ ok: false, error: 'stale_version' });
    expect(store.doorWrites).toBe(1);
    expect(store.markWrites).toHaveLength(1);
  });

  test('writes neither the move nor the door when the write is refused', async () => {
    const { store, core, body } = setup();
    store.failNextWrite('stale');
    expect(await core('u1', body(T1, [[2, 1]]))).toStrictEqual({
      ok: false,
      error: 'stale_version',
    });
    expect(store.doorWrites).toBe(0);
    expect(edgeAt(store.board.map, DOOR)?.kind).toBe('secretDoor');
  });

  test('finds again, on a later move, a door the game master has not revealed, and leaves one that is revealed as it is', async () => {
    const { store, core, body } = setup({ edge: { kind: 'door', state: 'open' } });
    const before = structuredClone(store.board.map);
    await core('u1', body(T1, [[2, 1]]));
    expect(store.board.map).toStrictEqual(before);
    expect(store.doorWrites).toBe(0);
  });
});

describe('what is not a find of a secret door', () => {
  test.each([
    ['a trap', zone('trap')],
    ['a trigger', zone('trigger', { dc: null })],
    ['an area', zone('area')],
  ])('%s that touches the door leaves it secret', async (_name, touching) => {
    const { store, core, body } = setup({ zones: [touching] });
    await core('u1', body(T1, [[2, 1]]));
    expect(store.doorWrites).toBe(0);
    expect(edgeAt(store.board.map, DOOR)?.kind).toBe('secretDoor');
  });

  test('a secret zone that touches no secret door is the find of PR1: no map is written', async () => {
    const { store, core, body } = setup({ zones: [zone('secret', { cells: [at(3, 2)] })] });
    await core('u1', body(T1, [[2, 2]]));
    expect(store.doorWrites).toBe(0);
    expect(store.saves).toBe(0);
    expect(store.markWrites).toStrictEqual([[{ zoneId: 'losa', score: 12, dc: 10 }]]);
    expect(edgeAt(store.board.map, DOOR)?.kind).toBe('secretDoor');
  });

  test('a creature that is not of the party finds nothing', async () => {
    const tokens = [boardToken({ id: FOE, side: 'foe', ownerId: null, x: 1, y: 1 })];
    const { store, core, body } = setup({ tokens });
    await core('gm', body(FOE, [[2, 1]]));
    expect(store.doorWrites).toBe(0);
  });

  test('a find that falls short leaves the door secret', async () => {
    const { store, core, body } = setup({ bonus: -3 });
    await core('u1', body(T1, [[2, 1]]));
    expect(store.doorWrites).toBe(0);
    expect(store.markWrites).toStrictEqual([[{ zoneId: 'losa', score: 7, dc: 10 }]]);
  });

  test('a move without noticing rules reveals nothing', async () => {
    const store = createFakeBoardStore(
      board({}, lit([zone('secret')], { kind: 'secretDoor', state: 'closed' })),
    );
    store.setRole('u1', 'player');
    const core = createMoveCore({
      store,
      roles: store,
      movementFor: () => srdMovement,
      visionFor,
    });
    await core('u1', { boardId: BOARD, tokenId: T1, path: [{ x: 2, y: 1 }], version: 7 });
    expect(store.doorWrites).toBe(0);
  });
});

describe('the twin: the same move on a secret door that is missed and on a plain wall', () => {
  test('is answered, versioned and written alike, whoever asks', async () => {
    const runs = [];
    for (const edge of [{ kind: 'secretDoor', state: 'closed' }, { kind: 'wall' }] as Edge[]) {
      const { store, handler, body } = setup({ edge, bonus: -3 });
      const reply = await handler('u1', body(T1, [[2, 1]]));
      runs.push({
        reply,
        version: store.board.version,
        marks: store.markWrites,
        stored: store.marks,
        moves: store.moves,
        saves: store.saves,
        doorWrites: store.doorWrites,
        shown: store.shown,
        fog: store.fog,
      });
    }
    expect(runs[0]).toStrictEqual(runs[1]);
  });
});
