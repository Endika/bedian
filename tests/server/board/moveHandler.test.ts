import { describe, expect, test } from 'vitest';
import type { Edge } from '../../../src/domain/board/GridMap';
import type { MoveReason } from '../../../src/domain/board/MoveError';
import type { MovementPolicy } from '../../../src/domain/mechanics/MovementPolicy';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { createMoveHandler } from '../../../src/server/board/moveHandler';
import type { CombatTurns, LoadedBoard, TurnStanding } from '../../../src/server/board/ports';
import { openMap, withEdge, withTerrain, withWall } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import {
  BOARD,
  board,
  boardToken,
  FOE,
  HIDDEN_FOE,
  T1,
  T2,
  table,
  visionFor,
} from './boardFixtures';

const movementFor = (profileId: string): MovementPolicy | null =>
  profileId === 'srd-5.2' ? srdMovement : null;

function setup(store = table()) {
  const handle = createMoveHandler({ store, roles: store, movementFor, visionFor });
  const move = (user: string, tokenId: string, path: [number, number][], version = 7) =>
    handle(user, { boardId: BOARD, tokenId, path: path.map(([x, y]) => ({ x, y })), version });
  return { store, move, handle };
}

const refused = (reason: MoveReason, step: number) => ({
  ok: false,
  error: 'move_refused',
  reason,
  step,
});

describe('a good move', () => {
  test('puts the token on the last cell, bumps the version and answers cost and tokens', async () => {
    const { store, move } = setup();
    const reply = await move('u1', T1, [
      [2, 1],
      [3, 2],
    ]);
    expect(reply).toMatchObject({ ok: true, version: 8, cost: 10 });
    expect(store.board.tokens.find((t) => t.id === T1)).toMatchObject({ x: 3, y: 2 });
    expect(store.moves).toStrictEqual([{ tokenId: T1, to: { x: 3, y: 2 }, version: 7 }]);
  });

  test('tells a player only of the tokens players are shown, the moved one at its new place', async () => {
    const { move } = setup();
    const reply = await move('u1', T1, [[2, 1]]);
    expect(reply.ok && reply.tokens.map((t) => [t.id, t.x, t.y])).toStrictEqual([
      [T1, 2, 1],
      [T2, 6, 6],
      [FOE, 4, 4],
    ]);
  });

  test('tells a player all the bars of their own token and the shown ones of the others', async () => {
    const own = { name: 'Fuerza', current: 4, max: 10, extra: 0, shown: false };
    const shown = { name: 'Magia', current: 1, max: 3, extra: 0, shown: true };
    const store = table();
    store.board.tokens[0] = boardToken({
      id: T1,
      ownerId: 'u1',
      x: 1,
      y: 1,
      bars: [own, shown, null],
    });
    store.board.tokens[1] = boardToken({
      id: T2,
      ownerId: 'u2',
      x: 6,
      y: 6,
      bars: [own, shown, null],
    });
    const { move } = setup(store);
    const reply = await move('u1', T1, [[2, 1]]);
    expect(reply.ok && reply.tokens.map((t) => [t.id, t.bars])).toStrictEqual([
      [T1, [own, shown, null]],
      [T2, [null, shown, null]],
      [FOE, [null, null, null]],
    ]);
  });

  test('tells the game master of all of them', async () => {
    const { move } = setup();
    const reply = await move('gm', T1, [[2, 1]]);
    expect(reply.ok && reply.tokens.map((t) => t.id)).toStrictEqual([T1, T2, FOE, HIDDEN_FOE]);
  });

  test('lets the game master move any token, a foe included, by the same rules', async () => {
    const { store, move } = setup();
    expect(await move('gm', FOE, [[4, 3]])).toMatchObject({ ok: true, cost: 5 });
    expect(store.board.tokens.find((t) => t.id === FOE)).toMatchObject({ x: 4, y: 3 });
    expect(await move('gm', FOE, [[4, 2]], 8)).toMatchObject({ ok: true, version: 9 });
  });

  test('lets the game master move a hidden foe too', async () => {
    const { store, move } = setup();
    expect(await move('gm', HIDDEN_FOE, [[4, 5]])).toMatchObject({ ok: true });
    expect(store.moves).toHaveLength(1);
  });

  test('ignores a place, a cost or an owner sent along with the path', async () => {
    const { store, handle } = setup();
    const reply = await handle('u1', {
      boardId: BOARD,
      tokenId: T1,
      path: [{ x: 2, y: 1, cost: 0 }],
      version: 7,
      x: 7,
      y: 7,
      cost: 0,
      ownerId: 'u2',
    });
    expect(reply).toMatchObject({ ok: true, cost: 5 });
    expect(store.board.tokens[0]).toMatchObject({ x: 2, y: 1, ownerId: 'u1' });
  });

  test('walks through a friend and through the neutral without paying more', async () => {
    const map = openMap(8, 8);
    const store = table({}, map);
    store.board.tokens.push(
      boardToken({
        id: 'a0000000-0000-4000-8000-0000000000a1',
        side: 'neutral',
        ownerId: null,
        x: 2,
        y: 1,
      }),
    );
    store.board.tokens.push(
      boardToken({
        id: 'a0000000-0000-4000-8000-0000000000a2',
        side: 'ambient',
        ownerId: null,
        x: 3,
        y: 1,
      }),
    );
    store.board.tokens.push(
      boardToken({
        id: 'a0000000-0000-4000-8000-0000000000a3',
        side: 'party',
        ownerId: 'u2',
        x: 4,
        y: 1,
      }),
    );
    const { move } = setup(store);
    expect(
      await move('u1', T1, [
        [2, 1],
        [3, 1],
        [4, 1],
        [5, 1],
      ]),
    ).toMatchObject({ ok: true, cost: 20 });
  });

  test('uses the speed of the token, not one the client names', async () => {
    const store = table();
    store.board.tokens[0] = boardToken({ id: T1, x: 1, y: 1, speedFeet: 10 });
    const { move } = setup(store);
    expect(
      await move('u1', T1, [
        [2, 1],
        [3, 1],
        [4, 1],
      ]),
    ).toStrictEqual(refused('too_far', 2));
    expect(
      await move('u1', T1, [
        [2, 1],
        [3, 1],
      ]),
    ).toMatchObject({ ok: true, cost: 10 });
  });

  test('prices the terrain and the creatures of the rule profile of the campaign', async () => {
    const { move } = setup(table({}, withTerrain(openMap(8, 8), { x: 2, y: 1 }, 'difficult')));
    expect(await move('u1', T1, [[2, 1]])).toMatchObject({ ok: true, cost: 10 });
  });
});

describe('every error of the movement rules comes from the server, with the whole map', () => {
  const run = async (
    map = openMap(8, 8),
    path: [number, number][],
    tokenId = T1,
    tweak?: (s: ReturnType<typeof table>) => void,
  ) => {
    const store = table({}, map);
    tweak?.(store);
    const { move } = setup(store);
    return { reply: await move('u1', tokenId, path), store };
  };

  test.each<[MoveReason, number, [number, number][]]>([
    ['out_of_bounds', 0, [[1, -1]]],
    [
      'out_of_bounds',
      1,
      [
        [0, 1],
        [-1, 1],
      ],
    ],
    ['not_adjacent', 0, [[3, 1]]],
    [
      'not_adjacent',
      1,
      [
        [2, 1],
        [2, 1],
      ],
    ],
    [
      'too_far',
      6,
      [
        [2, 1],
        [3, 1],
        [4, 1],
        [5, 1],
        [6, 1],
        [7, 1],
        [7, 2],
      ],
    ],
  ])('%s at step %i', async (reason, step, path) => {
    const { reply, store } = await run(undefined, path);
    expect(reply).toStrictEqual(refused(reason, step));
    expect(store.moves).toStrictEqual([]);
  });

  test('blocked_by_wall', async () => {
    const { reply, store } = await run(withWall(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }), [
      [2, 1],
    ]);
    expect(reply).toStrictEqual(refused('blocked_by_wall', 0));
    expect(store.moves).toStrictEqual([]);
  });

  test('corner_cut', async () => {
    const { reply } = await run(withWall(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }), [[2, 2]]);
    expect(reply).toStrictEqual(refused('corner_cut', 0));
  });

  test('impassable_terrain', async () => {
    const { reply } = await run(withTerrain(openMap(8, 8), { x: 2, y: 1 }, 'impassable'), [[2, 1]]);
    expect(reply).toStrictEqual(refused('impassable_terrain', 0));
  });

  test('blocked_by_creature: a foe of the same size is not crossed', async () => {
    const { reply } = await run(
      undefined,
      [
        [2, 1],
        [3, 1],
      ],
      T1,
      (s) => {
        s.board.tokens.push(
          boardToken({
            id: 'a0000000-0000-4000-8000-0000000000b1',
            side: 'foe',
            ownerId: null,
            x: 2,
            y: 1,
            visibleToParty: true,
          }),
        );
      },
    );
    expect(reply).toStrictEqual(refused('blocked_by_creature', 0));
  });

  test('occupied: not even a friend shares the last cell', async () => {
    const { reply } = await run(undefined, [[2, 1]], T1, (s) => {
      s.board.tokens.push(
        boardToken({ id: 'a0000000-0000-4000-8000-0000000000b2', ownerId: 'u2', x: 2, y: 1 }),
      );
    });
    expect(reply).toStrictEqual(refused('occupied', 0));
  });

  test('occupied: a creature the party does not see still holds its cell', async () => {
    const { move } = setup();
    expect(
      await move('gm', T2, [
        [5, 6],
        [5, 7],
        [4, 7],
        [4, 6],
      ]),
    ).toStrictEqual(refused('occupied', 3));
  });

  test('a secret door blocks as the wall it is, whatever its state', async () => {
    for (const state of ['closed', 'open', 'locked'] as const) {
      const edge: Edge = { kind: 'secretDoor', state };
      const { reply, store } = await run(
        withEdge(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }, edge),
        [[2, 1]],
      );
      expect(reply).toStrictEqual(refused('blocked_by_wall', 0));
      expect(store.moves).toStrictEqual([]);
    }
  });

  test('a closed, a locked and an open door: only the open one lets through', async () => {
    const door = (state: 'closed' | 'open' | 'locked') =>
      run(withEdge(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }, { kind: 'door', state }), [
        [2, 1],
      ]);
    expect((await door('closed')).reply).toStrictEqual(refused('blocked_by_wall', 0));
    expect((await door('locked')).reply).toStrictEqual(refused('blocked_by_wall', 0));
    expect((await door('open')).reply).toMatchObject({ ok: true });
  });
});

describe('who may move what', () => {
  test('a player cannot move the token of another person', async () => {
    const { store, move } = setup();
    expect(await move('u1', T2, [[5, 6]])).toStrictEqual({ ok: false, error: 'not_your_token' });
    expect(store.moves).toStrictEqual([]);
  });

  test('the answer to a player holds no sign of which token is a copy', async () => {
    const { store, move } = setup();
    store.board.tokens.push(
      boardToken({
        id: 'c0000000-0000-4000-8000-000000000001',
        side: 'foe',
        ownerId: null,
        x: 5,
        y: 4,
        label: 'Orco',
        visibleToParty: true,
        copyOf: FOE,
      }),
    );
    const reply = await move('u1', T1, [[2, 1]]);
    expect(reply).toMatchObject({ ok: true });
    expect(JSON.stringify(reply)).not.toContain('"copyOf":"');
  });

  test('nor a copy of their own token: the answer is the one of a token that is not theirs', async () => {
    const { store, move } = setup();
    store.board.tokens.push(
      boardToken({
        id: 'c0000000-0000-4000-8000-000000000001',
        ownerId: 'u1',
        x: 2,
        y: 2,
        copyOf: T1,
      }),
    );
    expect(await move('u1', 'c0000000-0000-4000-8000-000000000001', [[2, 3]])).toStrictEqual({
      ok: false,
      error: 'not_your_token',
    });
    expect(store.moves).toStrictEqual([]);
  });

  test('nor a foe they can see', async () => {
    const { move } = setup();
    expect(await move('u1', FOE, [[4, 3]])).toStrictEqual({ ok: false, error: 'not_your_token' });
  });

  test('a token they are not shown answers as one that does not exist', async () => {
    const { store, move } = setup();
    expect(await move('u1', HIDDEN_FOE, [[4, 5]])).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
    expect(await move('u1', 'a0000000-0000-4000-8000-0000000000ff', [[4, 5]])).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
    expect(store.moves).toStrictEqual([]);
  });

  test('a token of the party that is hidden is still theirs to move', async () => {
    const store = table();
    store.board.tokens[0] = boardToken({ id: T1, x: 1, y: 1, hidden: true });
    expect(await setup(store).move('u1', T1, [[2, 1]])).toMatchObject({ ok: true });
  });

  test('a hidden foe is not shown to a player even if the table names them its owner', async () => {
    const store = table();
    store.board.tokens[0] = boardToken({ id: T1, side: 'foe', ownerId: 'u1', hidden: true });
    expect(await setup(store).move('u1', T1, [[2, 1]])).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
  });

  test('the owner moves their own token, an owner that is no one else', async () => {
    const { move } = setup();
    expect(await move('u2', T2, [[5, 6]])).toMatchObject({ ok: true });
  });

  test('someone who is not in the campaign finds no board, as if there were none', async () => {
    const { store, move } = setup();
    expect(await move('stranger', T1, [[2, 1]])).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
    expect(store.moves).toStrictEqual([]);
  });

  test('an unknown board is no board', async () => {
    const { handle } = setup();
    expect(
      await handle('u1', {
        boardId: 'b0000000-0000-4000-8000-0000000000ff',
        tokenId: T1,
        path: [{ x: 2, y: 1 }],
        version: 7,
      }),
    ).toStrictEqual({ ok: false, error: 'board_not_found' });
  });
});

describe('the version', () => {
  test('an old one is turned back before anything is looked at, and nothing moves', async () => {
    const { store, move } = setup();
    expect(await move('u1', T1, [[2, 1]], 6)).toStrictEqual({ ok: false, error: 'stale_version' });
    expect(await move('u1', T1, [[2, 1]], 8)).toStrictEqual({ ok: false, error: 'stale_version' });
    expect(store.moves).toStrictEqual([]);
    expect(store.board.version).toBe(7);
  });

  test('a move that loses the race at the write is turned back too', async () => {
    const { store, move } = setup();
    store.failNextWrite('stale');
    expect(await move('u1', T1, [[2, 1]])).toStrictEqual({ ok: false, error: 'stale_version' });
  });

  test('the second of two moves with the same version is turned back', async () => {
    const { move } = setup();
    expect(await move('u1', T1, [[2, 1]])).toMatchObject({ ok: true, version: 8 });
    expect(await move('u2', T2, [[5, 6]])).toStrictEqual({ ok: false, error: 'stale_version' });
  });

  test('a token that went away before the write is not found, and any other failure is unavailable', async () => {
    const { store, move } = setup();
    store.failNextWrite('not_found');
    expect(await move('u1', T1, [[2, 1]])).toStrictEqual({ ok: false, error: 'token_not_found' });
    store.failNextWrite('unavailable');
    expect(await move('u1', T1, [[2, 1]])).toStrictEqual({ ok: false, error: 'unavailable' });
  });
});

describe('what it refuses to read', () => {
  const good = { boardId: BOARD, tokenId: T1, path: [{ x: 2, y: 1 }], version: 7 };

  test.each([
    ['null', null],
    ['no board', { ...good, boardId: undefined }],
    ['an empty path', { ...good, path: [] }],
    ['a version that is not a number', { ...good, version: '7' }],
  ])('%s is an invalid request and touches nothing', async (_, body) => {
    const { store, handle } = setup();
    expect(await handle('u1', body)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(store.moves).toStrictEqual([]);
  });

  test('a profile the server does not know cannot be played', async () => {
    const { move } = setup(table({ profileId: 'unknown' }));
    expect(await move('u1', T1, [[2, 1]])).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test.each([
    ['how it moves', { movementFor: () => null, visionFor }],
    ['how it sees', { movementFor, visionFor: () => null }],
  ])('a profile the server does not know %s cannot be played', async (_, policies) => {
    const store = table();
    const handle = createMoveHandler({ store, roles: store, ...policies });
    expect(await handle('u1', good)).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(store.moves).toStrictEqual([]);
  });

  test('a store that fails is not hidden', async () => {
    const store = createFakeBoardStore(board());
    store.load = async () => {
      throw new Error('boom');
    };
    await expect(
      createMoveHandler({ store, roles: store, movementFor, visionFor })('u1', good),
    ).rejects.toThrow('boom');
  });
});

describe('sight after a move', () => {
  const NEUTRAL = 'a0000000-0000-4000-8000-0000000000a1';
  const SCENERY = 'a0000000-0000-4000-8000-0000000000a2';

  /** A corridor of 16 cells with Ana (u1) in it, carrying a torch that lights two cells around her. */
  function corridor(tokens = [boardToken({ id: T1, ownerId: 'u1', x: 2, y: 0, speedFeet: 100 })]) {
    const map = {
      ...openMap(16, 1),
      lights: [
        {
          id: 'torch',
          x: 0,
          y: 0,
          brightFeet: 10,
          dimFeet: 0,
          color: '#ffffff',
          flicker: 'none' as const,
          tokenId: T1,
        },
      ],
    };
    return setup(table({ tokens }, map));
  }
  const foeAt = (x: number, visibleToParty: boolean, extra = {}) =>
    boardToken({
      id: FOE,
      side: 'foe',
      ownerId: null,
      x,
      y: 0,
      visibleToParty,
      label: 'Orco',
      ...extra,
    });
  const ana = boardToken({ id: T1, ownerId: 'u1', x: 2, y: 0, speedFeet: 100 });

  test('a foe that leaves sight stops reaching the player in the same reply', async () => {
    const { store, move } = corridor([ana, foeAt(4, true)]);
    const reply = await move('u1', T1, [[1, 0]]);
    expect(reply.ok && reply.tokens.map((t) => t.id)).toStrictEqual([T1]);
    expect(store.board.tokens.find((t) => t.id === FOE)?.visibleToParty).toBe(false);
  });

  test('while the game master is still told of it, as not seen', async () => {
    const { move } = corridor([ana, foeAt(4, true)]);
    const reply = await move('gm', T1, [[1, 0]]);
    expect(reply.ok && reply.tokens.map((t) => [t.id, t.visibleToParty])).toStrictEqual([
      [T1, false],
      [FOE, false],
    ]);
  });

  test('a foe that comes into sight reaches the player in the same reply, flagged', async () => {
    const { store, move } = corridor([ana, foeAt(6, false)]);
    const reply = await move('u1', T1, [
      [3, 0],
      [4, 0],
    ]);
    expect(reply.ok && reply.tokens.map((t) => [t.id, t.visibleToParty])).toStrictEqual([
      [T1, false],
      [FOE, true],
    ]);
    expect(store.board.tokens.find((t) => t.id === FOE)?.visibleToParty).toBe(true);
  });

  test('a neutral is seen like a foe, and the scenery is the same as before', async () => {
    const { store, move } = corridor([
      ana,
      boardToken({ id: NEUTRAL, side: 'neutral', ownerId: null, x: 4, y: 0 }),
      boardToken({ id: SCENERY, side: 'ambient', ownerId: null, x: 15, y: 0 }),
    ]);
    const reply = await move('u1', T1, [[3, 0]]);
    expect(reply.ok && reply.tokens.map((t) => [t.id, t.visibleToParty])).toStrictEqual([
      [T1, false],
      [NEUTRAL, true],
      [SCENERY, false],
    ]);
    expect(store.board.tokens.map((t) => t.visibleToParty)).toStrictEqual([false, true, false]);
  });

  test('a hidden foe in the light is seen by the party but not told to the player', async () => {
    const { store, move } = corridor([ana, foeAt(4, false, { hidden: true })]);
    const reply = await move('u1', T1, [[3, 0]]);
    expect(reply.ok && reply.tokens.map((t) => t.id)).toStrictEqual([T1]);
    expect(store.board.tokens.find((t) => t.id === FOE)?.visibleToParty).toBe(true);
  });

  test('the game master moving a foe out of the light changes who is seen', async () => {
    const { store, move } = corridor([ana, foeAt(3, true)]);
    const reply = await move('gm', FOE, [[4, 0]]);
    expect(reply.ok && reply.tokens.find((t) => t.id === FOE)).toMatchObject({
      x: 4,
      visibleToParty: true,
    });
    await move('gm', FOE, [[5, 0]], 8);
    expect(store.board.tokens.find((t) => t.id === FOE)?.visibleToParty).toBe(false);
  });

  test('what was explored is not lost by walking away, and is added to as the party goes', async () => {
    const { store, move } = corridor();
    await move('u1', T1, [[3, 0]]);
    expect(Array.from(store.fog.bits)).toStrictEqual([0b00111110, 0]);
    const far = Array.from({ length: 10 }, (_, step): [number, number] => [4 + step, 0]);
    expect(await move('u1', T1, far, 8)).toMatchObject({ ok: true, version: 9 });
    expect(Array.from(store.fog.bits)).toStrictEqual([0b00111110, 0b11111000]);
  });

  test('records the sight of the move that was made, not of a refused one', async () => {
    const { store, move } = corridor();
    await move('u1', T1, [[3, 1]]);
    expect(Array.from(store.fog.bits)).toStrictEqual([0, 0]);
  });

  test('a stale or refused write records nothing', async () => {
    const { store, move } = corridor([ana, foeAt(4, false)]);
    store.failNextWrite('stale');
    await move('u1', T1, [[3, 0]]);
    expect(store.board.tokens.find((t) => t.id === FOE)?.visibleToParty).toBe(false);
    expect(Array.from(store.fog.bits)).toStrictEqual([0, 0]);
  });
});

describe('tokens a player does not see', () => {
  const UNSEEN = 'a0000000-0000-4000-8000-0000000000c1';
  const BLOCKED = { ok: false, error: 'move_blocked' };

  /** Ana (u1) at (1,1) and, on the board, a token she is not shown at `at`. */
  function withUnseen(extra: Partial<Parameters<typeof boardToken>[0]>, at: [number, number]) {
    return setup(
      table({
        tokens: [
          boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1 }),
          boardToken({
            id: UNSEEN,
            side: 'foe',
            ownerId: null,
            x: at[0],
            y: at[1],
            visibleToParty: false,
            ...extra,
          }),
        ],
      }),
    );
  }

  test('a move that ends on one is refused with no reason and no step, and writes nothing', async () => {
    const { store, move } = withUnseen({}, [3, 1]);
    const reply = await move('u1', T1, [
      [2, 1],
      [3, 1],
    ]);
    expect(reply).toStrictEqual(BLOCKED);
    expect(store.moves).toStrictEqual([]);
    expect(store.board.version).toBe(7);
  });

  test('so is one that would cross a foe it does not see', async () => {
    const { reply } = await withUnseen({}, [3, 1])
      .move('u1', T1, [
        [2, 1],
        [3, 1],
        [4, 1],
      ])
      .then((result) => ({ reply: result }));
    expect(reply).toStrictEqual(BLOCKED);
  });

  test('and a friend on the last cell, which would be `occupied` if it were seen', async () => {
    const { move } = withUnseen({ side: 'neutral' }, [2, 1]);
    expect(await move('u1', T1, [[2, 1]])).toStrictEqual(BLOCKED);
  });

  test('and a hidden foe that the party sees but the player is not shown', async () => {
    const { move } = withUnseen({ hidden: true, visibleToParty: true }, [2, 1]);
    expect(await move('u1', T1, [[2, 1]])).toStrictEqual(BLOCKED);
  });

  test('the answer is the same wherever on the path the token stands', async () => {
    const path: [number, number][] = [
      [2, 1],
      [3, 1],
      [4, 1],
    ];
    const answers = await Promise.all(
      [2, 3, 4].map((x) => withUnseen({}, [x, 1]).move('u1', T1, path)),
    );
    expect(answers).toStrictEqual([BLOCKED, BLOCKED, BLOCKED]);
  });

  test('the game master, who sees every token, is told why', async () => {
    const { move, store } = withUnseen({}, [2, 1]);
    expect(await move('gm', T1, [[2, 1]])).toStrictEqual(refused('occupied', 0));
    expect(store.moves).toStrictEqual([]);
  });

  test.each([
    ['a friend', { side: 'neutral' as const }],
    ['a tall foe, whose space is slow to cross,', { category: 'gargantuan' as const }],
  ])(
    '%s it does not see can be walked through, at the cost of the visible board',
    async (_, unseen) => {
      const { store, move } = withUnseen(unseen, [2, 1]);
      expect(
        await move('u1', T1, [
          [2, 1],
          [3, 1],
        ]),
      ).toMatchObject({ ok: true, cost: 10 });
      expect(store.moves).toHaveLength(1);
    },
  );

  test('a rule broken in plain sight is reported as it is, whatever hides further on', async () => {
    const { store, move } = withUnseen({}, [3, 1]);
    store.board.map = withWall(store.board.map, { x: 1, y: 1 }, { x: 2, y: 1 });
    expect(
      await move('u1', T1, [
        [2, 1],
        [3, 1],
      ]),
    ).toStrictEqual(refused('blocked_by_wall', 0));
  });

  test('a token it does see keeps being a reason', async () => {
    const { move } = withUnseen({ visibleToParty: true }, [2, 1]);
    expect(await move('u1', T1, [[2, 1]])).toStrictEqual(refused('occupied', 0));
  });

  test('a token that stands nowhere near the path changes nothing', async () => {
    const { move } = withUnseen({}, [6, 6]);
    expect(await move('u1', T1, [[2, 1]])).toMatchObject({ ok: true, cost: 5 });
  });
});

describe('a board that is not the active one', () => {
  test('a player cannot move on it, and is told it is not there', async () => {
    const { store, move } = setup(table({ active: false }));
    expect(await move('u1', T1, [[2, 1]])).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(store.moves).toStrictEqual([]);
  });

  test('the game master moves on it as on any other', async () => {
    const { move } = setup(table({ active: false }));
    expect(await move('gm', T1, [[2, 1]])).toMatchObject({ ok: true });
  });
});

describe('a free move of the game master', () => {
  const freely = (user: string, tokenId: string, cell: [number, number], version = 7) => {
    const store = table({}, walledOff());
    const handle = createMoveHandler({ store, roles: store, movementFor, visionFor });
    return {
      store,
      reply: handle(user, {
        boardId: BOARD,
        tokenId,
        path: [{ x: cell[0], y: cell[1] }],
        version,
        free: true,
      }),
    };
  };

  /** A map cut in two by a wall between columns 3 and 4, with a pillar of rock at (2,2). */
  function walledOff() {
    let map = withTerrain({ ...openMap(8, 8), fog: false }, { x: 2, y: 2 }, 'impassable');
    for (let y = 0; y < 8; y++) map = withWall(map, { x: 3, y }, { x: 4, y });
    return map;
  }

  test('puts the token on the cell through the wall, at no cost, and says so to the game master', async () => {
    const { store, reply } = freely('gm', T1, [5, 1]);
    expect(await reply).toMatchObject({ ok: true, version: 8, cost: 0 });
    expect(store.moves).toStrictEqual([{ tokenId: T1, to: { x: 5, y: 1 }, version: 7 }]);
    expect(store.board.tokens.find((t) => t.id === T1)).toMatchObject({ x: 5, y: 1 });
  });

  test('moves a token that is out of reach of its speed, a foe too', async () => {
    const { store, reply } = freely('gm', FOE, [7, 0]);
    expect(await reply).toMatchObject({ ok: true, cost: 0 });
    expect(store.board.tokens.find((t) => t.id === FOE)).toMatchObject({ x: 7, y: 0 });
  });

  test('can leave a token where it stands', async () => {
    expect(await freely('gm', T1, [1, 1]).reply).toMatchObject({ ok: true, cost: 0 });
  });

  test('is not for a player, not even for their own token: nothing is moved', async () => {
    const { store, reply } = freely('u1', T1, [5, 1]);
    expect(await reply).toStrictEqual({ ok: false, error: 'forbidden' });
    expect(store.moves).toStrictEqual([]);
    expect(store.board.version).toBe(7);
  });

  test('does not let a player move the token of another either', async () => {
    const { store, reply } = freely('u2', T1, [5, 1]);
    expect(await reply).toStrictEqual({ ok: false, error: 'not_your_token' });
    expect(store.moves).toStrictEqual([]);
  });

  test.each([
    ['off the map', [8, 1], 'out_of_bounds'],
    ['over another token', [4, 4], 'occupied'],
    ['over a hidden one', [4, 6], 'occupied'],
    ['into the rock', [2, 2], 'impassable_terrain'],
  ] as const)('refuses a cell %s', async (_, cell, reason) => {
    const { store, reply } = freely('gm', T1, [cell[0], cell[1]]);
    expect(await reply).toStrictEqual(refused(reason, 0));
    expect(store.moves).toStrictEqual([]);
  });

  test('judges a large token by every cell it covers', async () => {
    const store = table({}, walledOff());
    store.board.tokens[0] = boardToken({
      id: T1,
      ownerId: 'u1',
      x: 0,
      y: 0,
      size: 2,
      category: 'large',
    });
    const handle = createMoveHandler({ store, roles: store, movementFor, visionFor });
    const ask = (x: number, y: number) =>
      handle('gm', { boardId: BOARD, tokenId: T1, path: [{ x, y }], version: 7, free: true });
    expect(await ask(1, 1)).toStrictEqual(refused('impassable_terrain', 0));
    expect(await ask(7, 7)).toStrictEqual(refused('out_of_bounds', 0));
    expect(await ask(5, 0)).toMatchObject({ ok: true });
  });

  test('is judged against the version the screen saw, and a token that is not there', async () => {
    expect(await freely('gm', T1, [5, 1], 6).reply).toStrictEqual({
      ok: false,
      error: 'stale_version',
    });
    expect(await freely('gm', 'a0000000-0000-4000-8000-0000000000ff', [5, 1]).reply).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
  });

  test('says the write failed when the table changed under it', async () => {
    const store = table({}, walledOff());
    store.failNextWrite('stale');
    const handle = createMoveHandler({ store, roles: store, movementFor, visionFor });
    expect(
      await handle('gm', {
        boardId: BOARD,
        tokenId: T1,
        path: [{ x: 5, y: 1 }],
        version: 7,
        free: true,
      }),
    ).toStrictEqual({ ok: false, error: 'stale_version' });
  });

  test('is a walk when free is not exactly true, and walls hold', async () => {
    const store = table({}, walledOff());
    const handle = createMoveHandler({ store, roles: store, movementFor, visionFor });
    const reply = await handle('gm', {
      boardId: BOARD,
      tokenId: T1,
      path: [{ x: 5, y: 1 }],
      version: 7,
      free: 'yes',
    });
    expect(reply).toMatchObject({ ok: false, error: 'move_refused' });
  });
});

describe('a move in a combat', () => {
  const COMBAT = 'f0000000-0000-4000-8000-000000000001';
  const turn = (over: Partial<Extract<TurnStanding, { kind: 'turn' }>> = {}): TurnStanding => ({
    kind: 'turn',
    combatId: COMBAT,
    round: 2,
    position: 3,
    remainingFeet: 10,
    prone: false,
    ...over,
  });

  function combatSetup(standing: TurnStanding) {
    const store = table();
    const asked: [LoadedBoard, string][] = [];
    const turns: CombatTurns = {
      standing: async (loaded, token) => {
        asked.push([loaded, token.id]);
        return standing;
      },
    };
    const handle = createMoveHandler({ store, roles: store, movementFor, visionFor, turns });
    const walk = (user: string, tokenId: string, cells: [number, number][], extra = {}) =>
      handle(user, {
        boardId: BOARD,
        tokenId,
        path: cells.map(([x, y]) => ({ x, y })),
        version: 7,
        ...extra,
      });
    return { store, asked, walk };
  }

  test('asks where the token stands, on the board the move is on', async () => {
    const { asked, walk, store } = combatSetup(turn());
    await walk('u1', T1, [[2, 1]]);
    expect(asked).toHaveLength(1);
    expect(asked[0]?.[1]).toBe(T1);
    expect(asked[0]?.[0].id).toBe(store.board.id);
  });

  test('walks as far as the turn has left and takes the cost from it with the move', async () => {
    const { store, walk } = combatSetup(turn({ remainingFeet: 10 }));
    expect(
      await walk('u1', T1, [
        [2, 1],
        [3, 1],
      ]),
    ).toMatchObject({ ok: true, cost: 10 });
    expect(store.spends).toStrictEqual([{ combatId: COMBAT, round: 2, position: 3, feet: 10 }]);
  });

  test('refuses a step that the feet left do not reach, even if the speed would', async () => {
    const { store, walk } = combatSetup(turn({ remainingFeet: 10 }));
    expect(
      await walk('u1', T1, [
        [2, 1],
        [3, 1],
        [4, 1],
      ]),
    ).toStrictEqual(refused('too_far', 2));
    expect(store.moves).toStrictEqual([]);
    expect(store.spends).toStrictEqual([]);
  });

  test('walks nowhere with no feet left', async () => {
    const { walk } = combatSetup(turn({ remainingFeet: 0 }));
    expect(await walk('u1', T1, [[2, 1]])).toStrictEqual(refused('too_far', 0));
  });

  test('lets the game master walk the token whose turn it is, and spends the same', async () => {
    const { store, walk } = combatSetup(turn({ remainingFeet: 5 }));
    expect(await walk('gm', FOE, [[4, 3]])).toMatchObject({ ok: true, cost: 5 });
    expect(
      await walk(
        'gm',
        FOE,
        [
          [4, 2],
          [4, 1],
        ],
        { version: 8 },
      ),
    ).toStrictEqual(refused('too_far', 1));
    expect(store.spends).toHaveLength(1);
  });

  test.each(['waiting', 'outside'] as const)(
    'refuses a player out of turn (%s) and says nothing of whose it is',
    async (kind) => {
      const { store, walk } = combatSetup({ kind });
      expect(await walk('u1', T1, [[2, 1]])).toStrictEqual({ ok: false, error: 'not_your_turn' });
      expect(store.moves).toStrictEqual([]);
    },
  );

  test.each(['waiting', 'outside', 'none'] as const)(
    'moves a token that is %s for the game master by the speed, and spends nothing',
    async (kind) => {
      const { store, walk } = combatSetup({ kind });
      expect(
        await walk('gm', FOE, [
          [4, 3],
          [4, 2],
          [4, 1],
          [4, 0],
        ]),
      ).toMatchObject({
        ok: true,
        cost: 20,
      });
      expect(store.moves).toHaveLength(1);
      expect(store.spends).toStrictEqual([]);
    },
  );

  test('moves a player whose board has no combat as it always did', async () => {
    const { store, walk } = combatSetup({ kind: 'none' });
    expect(await walk('u1', T1, [[2, 1]])).toMatchObject({ ok: true, cost: 5 });
    expect(store.spends).toStrictEqual([]);
  });

  test("does not look at the combat for a free move, which spends nothing and is the game master's", async () => {
    const { store, asked, walk } = combatSetup(turn());
    expect(await walk('gm', T1, [[5, 5]], { free: true })).toMatchObject({ ok: true, cost: 0 });
    expect(asked).toStrictEqual([]);
    expect(store.spends).toStrictEqual([]);
    expect(await walk('u1', T1, [[5, 5]], { free: true, version: 8 })).toStrictEqual({
      ok: false,
      error: 'forbidden',
    });
  });

  test('keeps the refusals of the token before it looks at the combat', async () => {
    const { asked, walk } = combatSetup(turn());
    expect(await walk('u1', T2, [[5, 6]])).toStrictEqual({ ok: false, error: 'not_your_token' });
    expect(await walk('u1', FOE, [[4, 3]])).toStrictEqual({ ok: false, error: 'not_your_token' });
    expect(asked).toStrictEqual([]);
  });

  test('does not walk a creature that is on the ground until it has stood up', async () => {
    const { store, walk } = combatSetup(turn({ prone: true }));
    expect(await walk('u1', T1, [[2, 1]])).toStrictEqual({ ok: false, error: 'must_stand' });
    expect(await walk('gm', FOE, [[4, 3]])).toStrictEqual({ ok: false, error: 'must_stand' });
    expect(store.moves).toStrictEqual([]);
  });

  test('lets the game master drag a creature that is on the ground out of its turn', async () => {
    const { walk } = combatSetup({ kind: 'waiting' });
    expect(await walk('gm', FOE, [[4, 3]])).toMatchObject({ ok: true });
  });

  test('says it cannot for rules of the combat it does not know', async () => {
    const { walk } = combatSetup({ kind: 'unavailable' });
    expect(await walk('u1', T1, [[2, 1]])).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test('writes nothing when the turn has moved between the look and the write', async () => {
    const { store, walk } = combatSetup(turn());
    store.failNextMoveTurn();
    expect(await walk('u1', T1, [[2, 1]])).toStrictEqual({ ok: false, error: 'turn_moved' });
    expect(store.moves).toStrictEqual([]);
  });
});
