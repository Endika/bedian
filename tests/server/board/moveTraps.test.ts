import { describe, expect, test } from 'vitest';
import type { GridMap, Trap, Zone } from '../../../src/domain/board/GridMap';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { createMoveCore, createMoveHandler } from '../../../src/server/board/moveHandler';
import { createWalkTraps } from '../../../src/server/board/moveTraps';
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

  test('is told the board as the effect left it, hit points and version', async () => {
    const { store, traps, core, body } = setup();
    const harm = { outcome: 'failure', damage: 7 };
    traps.fake.answer = { ok: true, result: harm };
    traps.fake.onEffect = () => {
      store.board.version += 1;
      const walker = store.board.tokens.find(({ id }) => id === T1);
      if (walker) walker.hpCurrent = 3;
    };
    const reply = await core('u1', body(T1, EAST));
    expect(reply).toMatchObject({ ok: true, version: 9 });
    expect(reply.ok && reply.trap).toStrictEqual({ name: 'Losa suelta', trap: TRAP, harm });
    expect(reply.ok && reply.tokens.find(({ id }) => id === T1)?.hpCurrent).toBe(3);
  });

  test('does not go off by moving inside it, or by standing in it when the walk starts', async () => {
    const { store, core, body } = setup({
      zones: [zone('losa', [at(1, 1), at(2, 1), at(3, 1)])],
    });
    expect(await core('u1', body(T1, EAST))).toMatchObject({ ok: true, trap: null });
    expect(store.secretWrites).toStrictEqual([undefined]);
    expect(store.board.tokens.find(({ id }) => id === T1)).toMatchObject({ x: 5 });
  });

  test('tells of no trap when the walk ended before it, and asks for nothing', async () => {
    const { store, traps } = setup();
    const [walker] = store.board.tokens;
    if (!walker) throw new Error('no token');
    const path = EAST.map(([x, y]) => ({ x, y }));
    const authorOf = async () => {
      throw new Error('asked');
    };
    const walk = await createWalkTraps({ ...traps.deps, authorOf })(store.board, walker, path);
    expect(walk?.cut).not.toBeNull();
    expect(await walk?.finish(null)).toStrictEqual({ wrote: false, trap: null });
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

  const foeGoes = async (token: object = {}) => {
    const warning = zone('aviso', [at(2, 1)], 'trigger');
    const foe = setup({
      zones: [zone('losa', [at(3, 1)]), warning],
      tokens: [
        boardToken({
          id: FOE,
          side: 'foe',
          ownerId: null,
          x: 1,
          y: 1,
          label: 'Orco',
          visibleToParty: true,
          ...token,
        }),
      ],
    });
    expect(await foe.core('gm', foe.body(FOE, EAST))).toMatchObject({ ok: true });
    return foe;
  };

  test('goes off under a foe too, which warns of nothing', async () => {
    const { store, traps } = await foeGoes();
    expect(store.board.tokens[0]).toMatchObject({ x: 3, y: 1 });
    expect(store.secretWrites).toMatchObject([
      { steps: [], trap: { lines: [{ text: 'Orco activa una trampa: Losa suelta.' }] } },
    ]);
    expect(traps.fake.effects).toMatchObject([{ request: { tokenId: FOE } }]);
  });

  test('is not for whom the players do not see, copies or the game master’s free move', async () => {
    for (const unseen of [{ hidden: true }, { visibleToParty: false }]) {
      const { store, traps } = await foeGoes(unseen);
      expect(traps.fake.reads).toBe(0);
      expect(store.board.tokens[0]).toMatchObject({ x: 5, y: 1 });
    }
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
});
