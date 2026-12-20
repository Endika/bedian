import { describe, expect, test } from 'vitest';
import type { GridMap, Trap, Zone } from '../../../src/domain/board/GridMap';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { createMoveCore, createMoveHandler } from '../../../src/server/board/moveHandler';
import type { TrapRead, TrapState } from '../../../src/server/board/ports';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { createFakeTraps } from '../../fakes/fakeTrapStates';
import { BOARD, board, boardToken, FOE, T1, T2, visionFor } from './boardFixtures';

const movementFor = (profileId: string) => (profileId === 'srd-5.2' ? srdMovement : null);

const TRAP: Trap = {
  abilityId: 'dex',
  dc: 13,
  damage: '2d10',
  damageTypeId: 'bludgeoning',
  halfOnSuccess: true,
  conditionId: null,
  rearms: false,
};

const at = (x: number, y: number) => y * 8 + x;

const zone = (
  id: string,
  cells: number[],
  kind: Zone['kind'] = 'trap',
  extra: Partial<Zone> = {},
): Zone => ({
  id,
  kind,
  name: id === 'losa' ? 'Losa suelta' : id,
  dc: 10,
  skillId: null,
  cells,
  ...(kind === 'trap' ? { trap: TRAP } : {}),
  ...extra,
});

const state = (zoneId: string, extra: Partial<TrapState> = {}): TrapState => ({
  zoneId,
  armed: true,
  timesSprung: 0,
  pendingTokenId: null,
  pendingKey: null,
  ...extra,
});

function setup({
  zones = [zone('losa', [at(3, 1)])],
  read = { states: [], stepped: [] } as TrapRead,
  tokens = undefined as ReturnType<typeof boardToken>[] | undefined,
  withTraps = true,
} = {}) {
  const map: GridMap = { ...openMap(8, 8), fog: false, ambientLight: 'bright', zones };
  const store = createFakeBoardStore(board(tokens ? { tokens } : {}, map));
  store.setRole('u1', 'player');
  store.setRole('u2', 'player');
  store.setRole('gm', 'gm');
  const traps = createFakeTraps(read);
  const make = {
    store,
    roles: store,
    movementFor,
    visionFor,
    ...(withTraps && { traps: traps.deps }),
  };
  const body = (tokenId: string, cells: [number, number][], extra = {}) => ({
    boardId: BOARD,
    tokenId,
    path: cells.map(([x, y]) => ({ x, y })),
    version: 7,
    ...extra,
  });
  return { store, traps, core: createMoveCore(make), handler: createMoveHandler(make), body };
}

const EAST: [number, number][] = [
  [2, 1],
  [3, 1],
  [4, 1],
  [5, 1],
];

describe('a walk into an armed trap', () => {
  test('is cut at the cell of the trap, charged by the feet walked, and the trap goes off with the move', async () => {
    const { store, traps, core, body } = setup();
    const reply = await core('u1', body(T1, EAST));
    expect(reply).toMatchObject({ ok: true, cost: 10 });
    expect(store.board.tokens.find(({ id }) => id === T1)).toMatchObject({ x: 3, y: 1 });
    const [secrets] = store.secretWrites;
    expect(secrets).toMatchObject({
      steps: [],
      trap: {
        zoneId: 'losa',
        count: 1,
        rearms: false,
        lines: [{ actor: { kind: 'ai_gm' }, text: 'Aldara activa una trampa: Losa suelta.' }],
      },
    });
    expect(secrets?.trap?.effectKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(secrets?.trap?.lineKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(secrets?.trap?.lineKey).not.toBe(secrets?.trap?.effectKey);
    expect(traps.fake.reads).toBe(1);
  });

  test('has its effect worked out afterwards, for the walker, under the key the move wrote, and then let go', async () => {
    const { store, traps, core, body } = setup();
    await core('u1', body(T1, EAST));
    const key = store.secretWrites[0]?.trap?.effectKey;
    expect(traps.fake.effects).toStrictEqual([
      {
        campaignId: store.board.campaignId,
        actor: { kind: 'ai_gm' },
        key,
        request: {
          kind: 'save',
          tokenId: T1,
          label: 'Losa suelta',
          abilityId: 'dex',
          dc: 13,
          damage: '2d10',
          damageTypeId: 'bludgeoning',
          halfOnSuccess: true,
          conditionId: null,
        },
      },
    ]);
    expect(traps.fake.settles).toStrictEqual([{ boardId: BOARD, zoneId: 'losa', key }]);
  });

  test('is signed by the owner when a person plays the game master', async () => {
    const { store, traps, core, body } = setup();
    traps.fake.author = { kind: 'person', userId: 'gm' };
    await core('u1', body(T1, EAST));
    expect(store.secretWrites[0]?.trap?.lines[0]?.actor).toStrictEqual({
      kind: 'person',
      userId: 'gm',
    });
    expect(traps.fake.effects[0]?.actor).toStrictEqual({ kind: 'person', userId: 'gm' });
  });

  test('answers a browser as it answers any move, with the board as the effect leaves it', async () => {
    const { store, handler, body, traps } = setup();
    traps.fake.answer = { ok: true, result: {} };
    const before = store.board.version;
    const reply = await handler('u1', body(T1, EAST));
    expect(Object.keys(reply)).toStrictEqual(['ok', 'version', 'cost', 'tokens']);
    expect(reply).toMatchObject({ ok: true, version: before + 1 });
    store.board.version += 1;
  });

  test('is told the board as the effect left it, hit points and version', async () => {
    const { store, traps, core, body } = setup();
    traps.fake.answer = { ok: true, result: {} };
    traps.fake.onEffect = () => {
      store.board.version += 1;
      const walker = store.board.tokens.find(({ id }) => id === T1);
      if (walker) walker.hpCurrent = 3;
    };
    const reply = await core('u1', body(T1, EAST));
    expect(reply).toMatchObject({ ok: true, version: 9 });
    expect(reply.ok && reply.tokens.find(({ id }) => id === T1)?.hpCurrent).toBe(3);
  });

  test('is the first trap only, even when there are two on the path and one goes in at the same step', async () => {
    const { store, core, body } = setup({
      zones: [
        zone('losa', [at(3, 1)]),
        zone('mismo', [at(3, 1)], 'trap'),
        zone('lejos', [at(5, 1)]),
      ],
    });
    await core('u1', body(T1, EAST));
    expect(store.secretWrites[0]?.trap?.zoneId).toBe('losa');
    expect(store.board.tokens.find(({ id }) => id === T1)).toMatchObject({ x: 3 });
  });

  test('goes off when the walker walks in on purpose, found or not, and for the game master who moves it', async () => {
    const found = setup();
    found.store.marks.push({ zoneId: 'losa', tokenId: T1, score: 15, dc: 10, found: true });
    await found.core('u1', found.body(T1, EAST));
    expect(found.store.secretWrites[0]?.trap?.zoneId).toBe('losa');
    const gm = setup();
    await gm.core('gm', gm.body(T1, EAST));
    expect(gm.store.secretWrites[0]?.trap?.zoneId).toBe('losa');
  });

  test('does not go off by moving inside it, or by standing in it when the walk starts', async () => {
    const { store, core, body } = setup({
      zones: [zone('losa', [at(1, 1), at(2, 1), at(3, 1)])],
    });
    await core('u1', body(T1, EAST));
    expect(store.secretWrites).toStrictEqual([undefined]);
    expect(store.board.tokens.find(({ id }) => id === T1)).toMatchObject({ x: 5 });
  });

  test('goes off again when the walker comes back in', async () => {
    const { store, core, body } = setup({ zones: [zone('losa', [at(1, 1), at(2, 1)])] });
    await core(
      'u1',
      body(T1, [
        [1, 2],
        [2, 1],
        [3, 1],
      ]),
    );
    expect(store.secretWrites[0]?.trap?.zoneId).toBe('losa');
  });

  test('is counted by the times it went off, and rearms as the trap says', async () => {
    const rearming = zone('losa', [at(3, 1)], 'trap', { trap: { ...TRAP, rearms: true } });
    const { store, core, body } = setup({
      zones: [rearming],
      read: { states: [state('losa', { timesSprung: 2 })], stepped: [] },
    });
    await core('u1', body(T1, EAST));
    expect(store.secretWrites[0]?.trap).toMatchObject({ count: 3, rearms: true });
  });

  test('has no effect to work out when the trap does no damage and gives no condition', async () => {
    const quiet = zone('losa', [at(3, 1)], 'trap', {
      trap: { ...TRAP, damage: null, damageTypeId: null },
    });
    const { store, traps, core, body } = setup({ zones: [quiet] });
    await core('u1', body(T1, EAST));
    expect(store.secretWrites[0]?.trap?.effectKey).toBeNull();
    expect(traps.fake.effects).toStrictEqual([]);
    expect(traps.fake.settles).toStrictEqual([]);
    const condition = zone('losa', [at(3, 1)], 'trap', {
      trap: { ...TRAP, damage: null, damageTypeId: null, conditionId: 'restrained' },
    });
    const given = setup({ zones: [condition] });
    await given.core('u1', given.body(T1, EAST));
    expect(given.traps.fake.effects).toHaveLength(1);
  });

  test('is the same key and the same line key every time the same move is made', async () => {
    const one = setup();
    const other = setup();
    await one.core('u1', one.body(T1, EAST));
    await other.core('u1', other.body(T1, EAST));
    expect(one.store.secretWrites[0]?.trap).toStrictEqual(other.store.secretWrites[0]?.trap);
    const again = setup({ read: { states: [state('losa', { timesSprung: 1 })], stepped: [] } });
    await again.core('u1', again.body(T1, EAST));
    expect(again.store.secretWrites[0]?.trap?.effectKey).not.toBe(
      one.store.secretWrites[0]?.trap?.effectKey,
    );
  });
});

describe('a walk that is not cut', () => {
  test('lets through a trap that is disarmed, or waits for its effect', async () => {
    for (const quiet of [state('losa', { armed: false }), state('losa', { pendingKey: 'k' })]) {
      const { store, core, body } = setup({ read: { states: [quiet], stepped: [] } });
      await core('u1', body(T1, EAST));
      expect(store.board.tokens.find(({ id }) => id === T1)).toMatchObject({ x: 5 });
      expect(store.secretWrites[0]?.trap ?? null).toBeNull();
    }
  });

  test('lets through a trap that says nothing of what it does: it is only noticed', async () => {
    const bare = zone('losa', [at(3, 1)], 'trap', {});
    delete (bare as { trap?: Trap }).trap;
    const { store, core, body } = setup({ zones: [bare] });
    await core('u1', body(T1, EAST));
    expect(store.board.tokens.find(({ id }) => id === T1)).toMatchObject({ x: 5 });
  });

  test('is not for foes, copies or the game master’s free move', async () => {
    const foe = setup();
    await foe.core(
      'gm',
      foe.body(FOE, [
        [4, 3],
        [4, 2],
        [3, 1],
      ]),
    );
    expect(foe.traps.fake.reads).toBe(0);
    const copy = setup({
      tokens: [boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1, copyOf: T2 })],
    });
    await copy.core('gm', copy.body(T1, EAST));
    expect(copy.traps.fake.reads).toBe(0);
    const free = setup();
    await free.core('gm', free.body(T1, [[3, 1]], { free: true }));
    expect(free.traps.fake.reads).toBe(0);
    expect(free.store.secretWrites).toStrictEqual([undefined]);
    expect(free.store.board.tokens.find(({ id }) => id === T1)).toMatchObject({ x: 3, y: 1 });
  });

  test('is read for every move of a token of the party, trap or no trap', async () => {
    const { traps, core, body } = setup({ zones: [] });
    await core('u1', body(T1, [[2, 1]]));
    expect(traps.fake.reads).toBe(1);
  });

  test('reads the board no more often than a walk with no traps does, when there is nothing to finish', async () => {
    const loads = async (withTraps: boolean) => {
      const { store, core, body } = setup({ zones: [], withTraps });
      const load = store.load;
      let count = 0;
      store.load = async (boardId) => {
        count += 1;
        return load(boardId);
      };
      await core('u1', body(T1, [[2, 1]]));
      return count;
    };
    expect(await loads(true)).toBe(await loads(false));
  });

  test('is left alone when there is nothing to meet traps with, or what they are cannot be read', async () => {
    const without = setup({ withTraps: false });
    await without.core('u1', without.body(T1, EAST));
    expect(without.store.board.tokens.find(({ id }) => id === T1)).toMatchObject({ x: 5 });
    const failing = setup();
    failing.traps.fake.failRead = true;
    const reply = await failing.core('u1', failing.body(T1, EAST));
    expect(reply).toMatchObject({ ok: true, cost: 20 });
    expect(failing.store.board.tokens.find(({ id }) => id === T1)).toMatchObject({ x: 5 });
    expect(failing.traps.fake.effects).toStrictEqual([]);
  });
});

describe('a trap on a cell that another token holds', () => {
  const ally = (x: number) => boardToken({ id: T2, ownerId: 'u2', x, y: 1, label: 'Bran' });

  test('stops the walker on the last free cell before it, and the trap does not go off: nobody went in', async () => {
    const { store, core, body } = setup({
      tokens: [boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1 }), ally(3)],
    });
    const reply = await core('u1', body(T1, EAST));
    expect(reply).toMatchObject({ ok: true, cost: 5 });
    expect(store.board.tokens.find(({ id }) => id === T1)).toMatchObject({ x: 2, y: 1 });
    expect(store.secretWrites).toStrictEqual([undefined]);
  });

  test('does not go off for a walker that has not moved a cell', async () => {
    const { store, core, body } = setup({
      tokens: [boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1 }), ally(2)],
      zones: [zone('losa', [at(2, 1)])],
    });
    const reply = await core('u1', body(T1, EAST));
    expect(reply).toMatchObject({ ok: true, cost: 0 });
    expect(store.board.tokens.find(({ id }) => id === T1)).toMatchObject({ x: 1 });
    expect(store.secretWrites[0]?.trap ?? null).toBeNull();
  });
});

describe('a zone that warns', () => {
  const warning = zone('aviso', [at(2, 1)], 'trigger');

  test('is written as stepped on the first time somebody of the party goes into it', async () => {
    const { store, core, body } = setup({ zones: [warning] });
    await core('u1', body(T1, EAST));
    expect(store.secretWrites).toStrictEqual([{ steps: ['aviso'], trap: null }]);
  });

  test('is not written again once somebody has stepped on it', async () => {
    const { store, core, body } = setup({
      zones: [warning],
      read: { states: [], stepped: [{ zoneId: 'aviso', tokenId: T2 }] },
    });
    await core('u1', body(T1, EAST));
    expect(store.secretWrites).toStrictEqual([undefined]);
  });

  test('is written with the trap that goes off after it on the same walk, and not for the cells that were not walked', async () => {
    const both = setup({
      zones: [warning, zone('losa', [at(3, 1)]), zone('tarde', [at(4, 1)], 'trigger')],
    });
    await both.core('u1', both.body(T1, EAST));
    expect(both.store.secretWrites[0]).toMatchObject({
      steps: ['aviso'],
      trap: { zoneId: 'losa' },
    });
  });
});

describe('what a trap left to finish', () => {
  const pending = (extra: Partial<TrapState> = {}) =>
    state('losa', {
      armed: false,
      timesSprung: 1,
      pendingTokenId: T2,
      pendingKey: 'k-1',
      ...extra,
    });

  test('is finished by the next move of the party, and the answer is the board after it', async () => {
    const { store, traps, core, body } = setup({
      zones: [zone('losa', [at(6, 6)])],
      read: { states: [pending()], stepped: [] },
    });
    const reply = await core('u1', body(T1, [[2, 1]]));
    expect(reply).toMatchObject({ ok: true });
    expect(traps.fake.effects).toHaveLength(1);
    expect(traps.fake.effects[0]).toMatchObject({
      key: 'k-1',
      request: { kind: 'save', tokenId: T2 },
    });
    expect(traps.fake.settles).toStrictEqual([{ boardId: BOARD, zoneId: 'losa', key: 'k-1' }]);
    expect(store.secretWrites).toStrictEqual([undefined]);
  });

  test('is let go with nothing done when the zone no longer says what it does or the token is gone', async () => {
    const gone = setup({ zones: [], read: { states: [pending()], stepped: [] } });
    await gone.core('u1', gone.body(T1, [[2, 1]]));
    expect(gone.traps.fake.effects).toStrictEqual([]);
    expect(gone.traps.fake.settles).toHaveLength(1);
    const orphan = setup({
      zones: [zone('losa', [at(6, 6)])],
      read: { states: [pending({ pendingTokenId: null })], stepped: [] },
    });
    await orphan.core('u1', orphan.body(T1, [[2, 1]]));
    expect(orphan.traps.fake.effects).toStrictEqual([]);
    expect(orphan.traps.fake.settles).toHaveLength(1);
  });

  test('is let go when the effect can never be written, and kept when it can be tried again', async () => {
    const read = { states: [pending()], stepped: [] };
    const zones = [zone('losa', [at(6, 6)])];
    const final = setup({ zones, read });
    final.traps.fake.answer = { ok: false, error: 'invalid_target' };
    await final.core('u1', final.body(T1, [[2, 1]]));
    expect(final.traps.fake.settles).toHaveLength(1);
    for (const answer of [
      { ok: false, error: 'conflict' },
      { ok: false, error: 'rate_limited' },
      new Error('boom'),
    ] as const) {
      const later = setup({ zones, read });
      later.traps.fake.answer = answer;
      const reply = await later.core('u1', later.body(T1, [[2, 1]]));
      expect(reply.ok).toBe(true);
      expect(later.traps.fake.settles).toStrictEqual([]);
    }
  });

  test('is kept when letting it go fails, and the move is made all the same', async () => {
    const { traps, core, body } = setup({
      zones: [zone('losa', [at(6, 6)])],
      read: { states: [pending()], stepped: [] },
    });
    traps.fake.failSettle = true;
    expect(await core('u1', body(T1, [[2, 1]]))).toMatchObject({ ok: true });
  });

  test('is finished in order, one effect after the other', async () => {
    const { traps, core, body } = setup({
      zones: [zone('uno', [at(6, 6)]), zone('dos', [at(6, 5)])],
      read: {
        states: [
          pending({ zoneId: 'uno', pendingKey: 'k-1' }),
          pending({ zoneId: 'dos', pendingKey: 'k-2' }),
        ],
        stepped: [],
      },
    });
    await core('u1', body(T1, [[2, 1]]));
    expect(traps.fake.effects.map(({ key }) => key)).toStrictEqual(['k-1', 'k-2']);
  });

  test('is not touched by a move that fails to be written, and the trap that would have gone off does not', async () => {
    const { store, traps, handler, body } = setup({
      read: { states: [pending({ zoneId: 'otra' })], stepped: [] },
    });
    store.failNextWrite('stale');
    expect(await handler('u1', body(T1, EAST))).toStrictEqual({
      ok: false,
      error: 'stale_version',
    });
    expect(traps.fake.effects).toStrictEqual([]);
    expect(traps.fake.settles).toStrictEqual([]);
  });

  test('is answered as the move when the board cannot be read again afterwards', async () => {
    const { store, core, body } = setup();
    const load = store.load;
    let loads = 0;
    store.load = async (boardId) => {
      loads += 1;
      if (loads > 1) throw new Error('board lookup failed');
      return load(boardId);
    };
    expect(await core('u1', body(T1, EAST))).toMatchObject({ ok: true, version: 8 });
  });
});

describe('where a walk ends', () => {
  const ally = (x: number) => boardToken({ id: T2, ownerId: 'u2', x, y: 1, label: 'Bran' });

  test('is told, with the trap that went off as the reason, when the walk is cut by it', async () => {
    const { core, body } = setup();
    expect(await core('u1', body(T1, EAST))).toMatchObject({
      ok: true,
      stopped: { x: 3, y: 1, why: 'trap' },
    });
  });

  test('is told after the effect of an earlier trap was finished too', async () => {
    const { core, body } = setup({
      zones: [zone('losa', [at(3, 1)])],
      read: { states: [state('otra', { pendingTokenId: T2, pendingKey: 'k-1' })], stepped: [] },
    });
    expect(await core('u1', body(T1, EAST))).toMatchObject({
      stopped: { x: 3, y: 1, why: 'trap' },
    });
  });

  test('is told with no reason when the cell of the trap is held: nobody can say there was a trap', async () => {
    const { core, body } = setup({
      tokens: [boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1 }), ally(3)],
    });
    expect(await core('u1', body(T1, EAST))).toStrictEqual(
      expect.objectContaining({ stopped: { x: 2, y: 1, why: null } }),
    );
  });

  test('is not told when the walk gets to its end', async () => {
    const { core, body } = setup({ zones: [] });
    expect(await core('u1', body(T1, EAST))).toMatchObject({ ok: true, stopped: null });
  });

  test('is not told when there is nothing to meet traps with', async () => {
    const { core, body } = setup({ withTraps: false });
    expect(await core('u1', body(T1, EAST))).toMatchObject({ ok: true, stopped: null });
  });
});
