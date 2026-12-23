import { describe, expect, test } from 'vitest';
import { edgeAt } from '../../../src/domain/board/doors';
import { verticalIndex } from '../../../src/domain/board/edges';
import type { Edge, GridMap, Zone } from '../../../src/domain/board/GridMap';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdPerception } from '../../../src/domain/mechanics/srd/srdPerception';
import { createMoveCore, createMoveHandler } from '../../../src/server/board/moveHandler';
import { createSecretsHandler } from '../../../src/server/board/secretsHandler';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { BOARD, board, boardToken, T1, T2, visionFor } from './boardFixtures';

const WOLF = 'a0000000-0000-4000-8000-0000000000a1';

const lit = (zones: Zone[] = [], edge?: Edge): GridMap => {
  const map: GridMap = { ...openMap(8, 8), fog: false, ambientLight: 'bright', zones };
  return edge ? withEdge(map, { x: 3, y: 1 }, { x: 4, y: 1 }, edge) : map;
};

const wolf = (overrides = {}) =>
  boardToken({
    id: WOLF,
    side: 'foe',
    ownerId: null,
    label: 'Lobo',
    x: 3,
    y: 1,
    hidden: true,
    noticeDc: 10,
    ...overrides,
  });

const party = () => [
  boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1 }),
  boardToken({ id: T2, ownerId: 'u2', x: 6, y: 6, label: 'Bran' }),
];

function setup({ tokens = [...party(), wolf()], map = lit(), bonus = 2 } = {}) {
  const store = createFakeBoardStore(board({ tokens }, map));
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

const wolfOf = (store: ReturnType<typeof setup>['store']) =>
  store.board.tokens.find(({ id }) => id === WOLF);

describe('a token of the party that walks near a creature that hides', () => {
  test('makes a passive check against its difficulty and has the mark written with the move, under the id of the creature', async () => {
    const { store, core, body } = setup();
    await core('u1', body(T1, [[2, 1]]));
    expect(store.markWrites).toStrictEqual([[{ zoneId: WOLF, score: 12, dc: 10, cells: [11] }]]);
    expect(store.marks).toStrictEqual([
      { zoneId: WOLF, tokenId: T1, score: 12, dc: 10, cells: [11], found: true },
    ]);
  });

  test('does not show it: the creature stays hidden, and the version moves as for any move', async () => {
    const { store, handler, body } = setup();
    const reply = await handler('u1', body(T1, [[2, 1]]));
    expect(wolfOf(store)).toMatchObject({ hidden: true, noticeDc: 10 });
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(reply.ok && reply.tokens.map(({ id }) => id)).not.toContain(WOLF);
    expect(store.board.version).toBe(8);
  });

  test('is not given a word of it in the answer of the core, which is of the map: the creature is no zone', async () => {
    const zone: Zone = { id: 'losa', kind: 'trap', name: 'L', dc: 10, skillId: null, cells: [9] };
    const { core, body } = setup({ map: lit([zone]) });
    const outcome = await core('u1', body(T1, [[2, 1]]));
    expect(outcome.ok && outcome.noticed.map(({ zoneId }) => zoneId)).toStrictEqual(['losa']);
    const alone = await setup().core('u1', body(T1, [[2, 1]]));
    expect(alone.ok && alone.noticed).toStrictEqual([]);
  });

  test.each([['shown', { hidden: false }]])('looks for nothing that is %s', async (_, change) => {
    const { store, core, body } = setup({ tokens: [...party(), wolf(change)] });
    await core('u1', body(T1, [[2, 1]]));
    expect(store.markWrites).toStrictEqual([[]]);
  });

  test('is not made to find a secret door by the creature that stands next to it', async () => {
    const { store, core, body } = setup({
      map: lit([], { kind: 'secretDoor', state: 'closed' }),
    });
    await core('u1', body(T1, [[2, 1]]));
    expect(store.marks[0]?.found).toBe(true);
    expect(store.doorWrites).toBe(0);
    expect(edgeAt(store.board.map, { axis: 'vertical', index: verticalIndex(8, 4, 1) })?.kind).toBe(
      'secretDoor',
    );
  });
});

describe('a creature that hides and is not noticed, and one that is', () => {
  const walk = [
    [2, 1],
    [3, 2],
  ] as [number, number][];

  async function run(tokens: ReturnType<typeof wolf>[], bonus = 2) {
    const world = setup({ tokens, bonus });
    const reply = await world.handler('u1', world.body(T1, walk));
    const secrets = await createSecretsHandler({
      store: world.store,
      roles: world.store,
      seats: world.store,
    })('u1', { boardId: BOARD, viewer: 'party' });
    return {
      reply,
      secrets,
      version: world.store.board.version,
      fog: world.store.fog,
      tokenWrites: world.store.tokenWrites,
      shown: world.store.board.tokens.filter(({ id }) => id !== WOLF),
    };
  }

  test('leave the same answer, version, sight, writes and secrets for the player as a board with nothing hidden', async () => {
    const quiet = await run(party());
    for (const hiding of [wolf({ noticeDc: 30 }), wolf({ noticeDc: 13 })]) {
      const world = await run([...party(), hiding]);
      expect(world.reply).toStrictEqual(quiet.reply);
      expect(world.version).toBe(quiet.version);
      expect(world.fog).toStrictEqual(quiet.fog);
      expect(world.tokenWrites).toBe(quiet.tokenWrites);
      expect(world.shown).toStrictEqual(quiet.shown);
      expect(world.secrets).toStrictEqual(quiet.secrets);
    }
  });
});
