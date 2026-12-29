import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import type { DoorState, GridMap } from '../../../src/domain/board/GridMap';
import type { DirectSpell } from '../../../src/domain/character/DirectSpell';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import type { ToolCall } from '../../../src/server/ai/gmPorts';
import { createToolRunner } from '../../../src/server/ai/gmToolRunner';
import type { Walked } from '../../../src/server/ai/moveTool';
import type { TravelReply } from '../../../src/server/ai/placeTravel';
import { succeed, type ToolContext } from '../../../src/server/ai/toolResult';
import { type ChangeMap, createChangeMap } from '../../../src/server/board/changeMap';
import { createMoveHandler, type Stopped } from '../../../src/server/board/moveHandler';
import type { Sprung } from '../../../src/server/board/moveTraps';
import { createPatchHandler, type PatchReply } from '../../../src/server/board/patchHandler';
import type { SearchReply } from '../../../src/server/board/searchHandler';
import type { TouchReply } from '../../../src/server/board/touchHandler';
import { uuidFromKey } from '../../../src/server/combat/uuidFromKey';
import type { RollReply } from '../../../src/server/dice/rollHandler';
import { createRollHandler } from '../../../src/server/dice/rollHandler';
import type { ApplyReply } from '../../../src/server/rest/restApply';
import { openMap, withEdge, withTerrain, withWall } from '../../domain/board/moveFixtures';
import { createFakeAiCombat } from '../../fakes/fakeAiCombat';
import { createFakeCasters } from '../../fakes/fakeCombats';
import { createFakeRollStore } from '../../fakes/fakeRollStore';
import { createFakeSearch } from '../../fakes/fakeSearch';
import { noConcentration, noLastingEffect } from '../../fakes/noConcentration';
import { noDoors } from '../../fakes/noDoors';
import { noRollEvents } from '../../fakes/rollEvents';
import { sequenceRng } from '../../fakes/sequenceRng';
import { board, boardToken, FOE, HIDDEN_FOE, T1, T2, table } from '../board/boardFixtures';

const BOARD_CAMPAIGN = board().campaignId;
const KNOWN_PLACE = 'f0000000-0000-4000-8000-000000000001';

const movementFor = (profileId: string) => (profileId === 'srd-5.2' ? srdMovement : null);
const visionFor = (profileId: string) => (profileId === 'srd-5.2' ? srdVision : null);

const GM = 'gm';
const KEY = 'e0000000-0000-4000-8000-000000000001';
const ROLL_ID = 'e0000000-0000-4000-8000-000000000002';

const context = (overrides: Partial<ToolContext> = {}): ToolContext => ({
  userId: GM,
  campaignId: BOARD_CAMPAIGN,
  boardId: board().id,
  ...overrides,
});

const call = (name: string, args: ToolCall['args'] = {}): ToolCall => ({
  id: 'call-1',
  name,
  args,
});

function setup(boardOverrides: Parameters<typeof table>[0] = {}, map?: GridMap) {
  const boards = table(boardOverrides, map);
  const rolls = createFakeRollStore();
  rolls.addMember(BOARD_CAMPAIGN, GM, 'gm');
  const rng = sequenceRng([14, 123456, 5, 6, 7]);
  const bodies: { move: unknown[]; roll: unknown[]; patch: unknown[]; travel: unknown[][] } = {
    move: [],
    roll: [],
    patch: [],
    travel: [],
  };
  const realMove = createMoveHandler({ store: boards, roles: boards, movementFor, visionFor });
  const realPatch = createPatchHandler({ store: boards, roles: boards, visionFor });
  const realRoll = createRollHandler({
    store: rolls,
    membership: rolls,
    settings: rolls,
    events: noRollEvents,
    rng,
    sha256: webCryptoSha256,
    newId: () => ROLL_ID,
  });
  const keys: (string | undefined)[] = [];
  const stub: {
    move?: Walked;
    doors?: Awaited<ReturnType<ChangeMap>>;
    fighting?: boolean;
    /** What the move answers each time it is asked, in place of `move`. */
    moves?: () => Walked;
    roll?: RollReply;
    patch?: PatchReply;
    travel?: TravelReply;
    /** The board of the place, once the party has been there. */
    known?: string;
    search?: SearchReply;
    touch?: TouchReply;
    rest?: ApplyReply;
    lost?: string[];
  } = {};
  const searching = createFakeSearch();
  const rested: { userId: string; body: unknown }[] = [];
  const combat = createFakeAiCombat();
  const spells = createFakeCasters();
  const gifts: unknown[][] = [];
  const awards: unknown[][] = [];
  const sheets: unknown[][] = [];
  const touched: unknown[] = [];
  const run = createToolRunner({
    boards,
    combat,
    casters: spells,
    award: async (...asked) => {
      awards.push(asked);
      return succeed(asked[1], { what: 'po' });
    },
    endConcentration: noConcentration,
    keepEffect: noLastingEffect,
    lostSpells: () => stub.lost?.splice(0) ?? [],
    giveHomebrew: async (...asked) => {
      gifts.push(asked);
      return succeed(asked[1], { item: 'Botas' });
    },
    sha256: webCryptoSha256,
    movementFor,
    changeMap: (loaded, map) =>
      stub.doors ? Promise.resolve(stub.doors) : createChangeMap(boards, visionFor)(loaded, map),
    combats: {
      current: async (campaignId) => (campaignId === BOARD_CAMPAIGN && stub.fighting ? {} : null),
    },
    creatureCalled: noDoors.creatureCalled,
    checks: {
      of: async (...asked) => {
        sheets.push(asked);
        return new Map([
          ['athletics', 3],
          ['str', 0],
        ]);
      },
    },
    placeMany: noDoors.placeMany,
    newId: () => KEY,
    rest: async (userId, body) => {
      rested.push({ userId, body });
      return stub.rest ?? { ok: true, day: 5 };
    },
    patch: async (userId, body) => {
      bodies.patch.push(body);
      return stub.patch ?? realPatch(userId, body);
    },
    travel: async (...asked) => {
      bodies.travel.push(asked);
      return stub.travel ?? { ok: false, error: 'place_not_found' };
    },
    boardOfPlace: async (campaignId, placeId) =>
      campaignId === BOARD_CAMPAIGN && placeId === KNOWN_PLACE ? (stub.known ?? null) : null,
    touch: async (board, token, at) => {
      touched.push([token.id, at, board.version]);
      return stub.touch ?? { ok: true, trap: null };
    },
    search: async (...asked) => {
      const reply = await searching(...asked);
      return stub.search ?? reply;
    },
    move: async (userId, body, key) => {
      bodies.move.push(body);
      keys.push(key);
      return stub.moves?.() ?? stub.move ?? realMove(userId, body);
    },
    roll: async (userId, body) => {
      bodies.roll.push(body);
      return stub.roll ?? realRoll(userId, body);
    },
  });
  return {
    spells,
    boards,
    rolls,
    bodies,
    gifts,
    awards,
    sheets,
    stub,
    run,
    rng,
    combat,
    keys,
    searching,
    rested,
    touched,
  };
}

describe('move_token and the doors on the way', () => {
  /** A corridor with Ana on its first cell and two doors: from the second cell to the third and from the fourth to the fifth. */
  function corridor(first: DoorState, second: DoorState = 'open', speedFeet = 30) {
    const door = (map: GridMap, x: number, state: DoorState) =>
      withEdge(map, { x, y: 0 }, { x: x + 1, y: 0 }, { kind: 'door', state });
    const map = door(door(openMap(6, 1), 1, first), 3, second);
    const made = setup({ tokens: [boardToken({ id: T1, x: 0, y: 0, speedFeet })] }, map);
    const go = (args: ToolCall['args'] = {}, x = 5) =>
      made.run(context(), call('move_token', { tokenId: T1, x, y: 0, ...args }));
    const states = () =>
      made.boards.board.map.edges.vertical.flatMap((e) => ('state' in e ? [e.state] : []));
    return { ...made, go, states };
  }

  test('opens the closed ones it goes through, says how many and leaves the rest', async () => {
    const { go, states, boards } = corridor('closed', 'closed');
    expect(await go({}, 2)).toMatchObject({
      ok: true,
      data: { cost: 10, openedDoors: 1, version: 9 },
    });
    expect(states()).toStrictEqual(['open', 'closed']);
    expect(boards.board.tokens[0]).toMatchObject({ x: 2, y: 0 });
  });

  test('writes no door when none is shut on the way', async () => {
    const { go, boards } = corridor('open', 'closed');
    const result = await go({}, 3);
    expect(result).toMatchObject({ ok: true });
    expect(result.data).not.toHaveProperty('openedDoors');
    expect(boards.saves).toBe(0);
  });

  test('opens the door of the room of whom it goes to, and waits for a locked one', async () => {
    for (const [state, reply] of [
      ['closed', { ok: true, data: { openedDoors: 1 } }],
      ['locked', { ok: false, code: 'door_locked' }],
    ] as const) {
      const wall = withWall(openMap(4, 2), { x: 1, y: 0 }, { x: 2, y: 0 });
      const map = withEdge(wall, { x: 1, y: 1 }, { x: 2, y: 1 }, { kind: 'door', state });
      const tokens = [
        boardToken({ id: T1, x: 0, y: 0 }),
        boardToken({ id: T2, side: 'neutral', ownerId: null, x: 2, y: 0 }),
      ];
      const { run } = setup({ tokens }, map);
      const went = await run(context(), call('move_token', { tokenId: T1, near: T2 }));
      expect(went).toMatchObject(reply);
    }
  });

  test('stays at this side when there is no door to whom it goes to', async () => {
    const map = [0, 1].reduce(
      (walled, y) => withWall(walled, { x: 1, y }, { x: 2, y }),
      openMap(4, 2),
    );
    const tokens = [
      boardToken({ id: T1, x: 0, y: 0 }),
      boardToken({ id: T2, side: 'neutral', ownerId: null, x: 2, y: 0 }),
    ];
    const { run, boards } = setup({ tokens }, map);
    expect(await run(context(), call('move_token', { tokenId: T1, near: T2 }))).toMatchObject({
      ok: true,
    });
    expect(boards.board.tokens[0]).toMatchObject({ x: 1, y: 0 });
  });

  test('is stopped by a locked one, until it is said to be open', async () => {
    const { go, states } = corridor('closed', 'locked');
    const refused = await go();
    expect(refused).toMatchObject({ ok: false, code: 'door_locked', data: {} });
    expect(refused).toHaveProperty('detail', expect.stringContaining('"unlock": true'));
    expect(states()).toStrictEqual(['closed', 'locked']);
    expect(await go({ unlock: true })).toMatchObject({ ok: true, data: { openedDoors: 2 } });
    expect(states()).toStrictEqual(['open', 'open']);
  });

  test('says there is no route when no door would give one', async () => {
    const { go } = corridor('closed', 'locked');
    expect(await go({}, 9)).toMatchObject({ ok: false, code: 'no_route' });
  });

  test('in a combat walks as far as it gets, and opens only the doors up to there', async () => {
    const far = corridor('closed', 'closed', 15);
    far.stub.fighting = true;
    expect(await far.go()).toMatchObject({
      ok: true,
      data: {
        cost: 15,
        openedDoors: 1,
        stopped: true,
        stoppedAtX: 3,
        stoppedAtY: 0,
        stoppedBecause: 'no_movement_left',
        walkNote:
          'it did walk, and is now on that cell, where its movement ran out: tell how far it got, never that it stayed where it was',
      },
    });
    expect(far.states()).toStrictEqual(['open', 'closed']);
    expect(far.boards.board.tokens[0]).toMatchObject({ x: 3, y: 0 });
    const short = corridor('closed', 'open', 5);
    short.stub.fighting = true;
    const kept = await short.go();
    expect(kept).toMatchObject({ ok: true, data: { cost: 5, stoppedAtX: 1 } });
    expect(kept.data).not.toHaveProperty('openedDoors');
    expect(short.states()).toStrictEqual(['closed', 'open']);
    const still = corridor('closed', 'open', 0);
    still.stub.fighting = true;
    expect(await still.go()).toMatchObject({
      ok: false,
      code: 'move_refused',
      data: { reason: 'too_far', step: 0 },
    });
    const near = corridor('closed', 'open', 25);
    near.stub.fighting = true;
    expect(await near.go()).toMatchObject({ ok: true, data: { openedDoors: 1 } });
  });

  test('asks again for less when the turn has less left than its speed, and never past where a friend stands', async () => {
    const { go, stub, bodies } = corridor('open', 'open');
    const left = [
      { ok: false, error: 'move_refused', reason: 'too_far', step: 3 },
      { ok: false, error: 'move_refused', reason: 'occupied', step: 2 },
      { ok: true, version: 9, cost: 10 },
    ] as const;
    let asked = 0;
    stub.moves = () => left[asked++] as Walked;
    expect(await go()).toMatchObject({
      ok: true,
      data: { cost: 10, stoppedAtX: 2, stoppedAtY: 0, stoppedBecause: 'no_movement_left' },
    });
    expect(bodies.move.map((body) => (body as { path: unknown[] }).path.length)).toStrictEqual([
      5, 3, 2,
    ]);
  });

  test('in a combat walks through the locked door it was told to open', async () => {
    const { go, stub, states } = corridor('locked', 'open', 15);
    stub.fighting = true;
    expect(await go({ unlock: true })).toMatchObject({
      ok: true,
      data: { cost: 15, openedDoors: 1, stoppedAtX: 3 },
    });
    expect(states()).toStrictEqual(['open', 'open']);
  });

  test('gives up when the board changed while it asked for less', async () => {
    const { go, stub, bodies } = corridor('open', 'open');
    const answers = [
      { ok: false, error: 'move_refused', reason: 'too_far', step: 3 },
      { ok: false, error: 'stale_version' },
    ] as const;
    let asked = 0;
    stub.moves = () => answers[asked++] as Walked;
    expect(await go()).toMatchObject({ ok: false, code: 'stale_version' });
    expect(bodies.move).toHaveLength(2);
  });

  test('is refused with nothing left to walk, or for what is not the movement', async () => {
    for (const [reason, step] of [
      ['too_far', 0],
      ['occupied', 4],
    ] as const) {
      const { go, stub, bodies } = corridor('open', 'open');
      stub.move = { ok: false, error: 'move_refused', reason, step };
      expect(await go()).toMatchObject({ ok: false, code: 'move_refused', data: { reason, step } });
      expect(bodies.move).toHaveLength(1);
    }
  });

  test('goes on as far as it is told out of a combat', async () => {
    const { go, stub, bodies } = corridor('closed', 'open', 5);
    stub.move = { ok: true, version: 9, cost: 25 };
    expect(await go()).toMatchObject({ ok: true, data: { openedDoors: 1 } });
    expect(bodies.move).toMatchObject([{ version: 8 }]);
  });

  test('does not walk when the doors could not be opened', async () => {
    const { go, stub, bodies } = corridor('closed');
    stub.doors = { ok: false, error: 'stale_version' };
    expect(await go()).toMatchObject({ ok: false, code: 'stale_version' });
    expect(bodies.move).toStrictEqual([]);
  });
});

describe('move_token that ends short', () => {
  const walked = (stopped: Stopped | null): Walked => ({
    ok: true,
    version: 9,
    cost: 5,
    stopped,
  });

  test('says where the token stopped and, when it was seen at the table, why', async () => {
    const { run, stub } = setup();
    stub.move = walked({ x: 3, y: 1, why: 'trap' });
    expect(await run(context(), call('move_token', { tokenId: T1, x: 5, y: 1 }))).toStrictEqual({
      id: 'call-1',
      name: 'move_token',
      ok: true,
      data: {
        version: 9,
        cost: 5,
        stopped: true,
        stoppedAtX: 3,
        stoppedAtY: 1,
        stoppedBecause: 'trap',
      },
    });
  });

  const NOTE =
    'its saving throws and its damage are rolled and written already: tell how it goes off, as what trapIs says and nothing else, and whom it hurts, and send no roll, force_save or apply_damage for it. Whoever has no "fell" is still up';

  test('says which trap went off and what it did, though it was on the last cell', async () => {
    const { run, stub } = setup();
    const harm = { outcome: 'failure', damage: 7 };
    const went = async (trap: Sprung) => {
      stub.move = { ok: true, version: 9, cost: 5, stopped: null, trap };
      return (await run(context(), call('move_token', { tokenId: T1, x: 5, y: 1 }))).data;
    };
    expect(await went({ name: 'Losa', harm })).toStrictEqual({
      version: 9,
      cost: 5,
      trapWentOff: 'Losa',
      trapDid: JSON.stringify(harm),
      trapNote: NOTE,
    });
    expect(await went({ name: '', harm: { ...harm, saves: '[1]' } })).toMatchObject({
      trapWentOff: 'a trap',
      trapDid: '[1]',
    });
    const net = {
      abilityId: 'dex',
      dc: 13,
      damage: null,
      damageTypeId: null,
      halfOnSuccess: true,
      conditionId: null,
      rearms: false,
    } as const;
    const rune = { ...net, damage: '2d6', damageTypeId: 'fire', burstFeet: 10 };
    expect(await went({ name: 'Runa', trap: rune, harm })).toMatchObject({
      trapIs: 'fire, a burst of 10 feet around it',
      trapNote: NOTE,
    });
    expect(await went({ name: 'Red', trap: { ...net, conditionId: 'restrained' } })).toStrictEqual({
      version: 9,
      cost: 5,
      trapWentOff: 'Red',
      trapIs: 'restrained',
      trapNote:
        'the server has yet to write what it does and will do it by itself: tell only that it goes off, and send no roll, force_save or apply_damage for it',
    });
    expect(await went({ name: 'Nada', trap: net })).not.toHaveProperty('trapIs');
    expect(await went({ name: 'Runa' })).toStrictEqual({
      version: 9,
      cost: 5,
      trapWentOff: 'Runa',
      trapNote: 'the map does not say what it does: that is yours to play',
    });
  });

  test('lets a character touch something, and tells of a trap only when one goes off', async () => {
    const { run, stub, touched } = setup();
    const touch = () => run(context(), call('touch', { tokenId: T1, x: 3, y: 1 }));
    expect(await touch()).toMatchObject({ ok: true, data: { done: true } });
    expect((await touch()).data).toStrictEqual({ done: true });
    expect(touched[0]).toStrictEqual([T1, { x: 3, y: 1 }, 7]);
    stub.touch = { ok: true, trap: { name: 'Cofre', harm: { damage: 7 } } };
    expect((await touch()).data).toStrictEqual({
      done: true,
      trapWentOff: 'Cofre',
      trapDid: '{"damage":7}',
      trapNote: NOTE,
    });
    stub.touch = { ok: false, error: 'out_of_reach' };
    expect(await touch()).toMatchObject({
      code: 'out_of_reach',
      detail: expect.stringContaining('not next to that cell'),
    });
  });

  describe('the door a character touches', () => {
    const atDoor = (state: DoorState) => {
      const map = withEdge(openMap(4, 1), { x: 0, y: 0 }, { x: 1, y: 0 }, { kind: 'door', state });
      const made = setup({ tokens: [boardToken({ id: T1, x: 0, y: 0 })] }, map);
      const touch = () => made.run(context(), call('touch', { tokenId: T1, x: 1, y: 0 }));
      const states = () =>
        made.boards.board.map.edges.vertical.flatMap((e) => ('state' in e ? [e.state] : []));
      return { ...made, touch, states };
    };

    test('opens, and the character stays at this side', async () => {
      const { touch, states, touched, boards } = atDoor('closed');
      expect((await touch()).data).toStrictEqual({
        done: true,
        doorOpened: true,
        doorNote: expect.stringContaining('move_token'),
      });
      expect(states()).toStrictEqual(['open']);
      expect(touched).toStrictEqual([[T1, { x: 1, y: 0 }, 8]]);
      expect(boards.board.tokens[0]).toMatchObject({ x: 0, y: 0 });
    });

    test('does not open with a lock, and nothing else happens', async () => {
      const { touch, states, touched } = atDoor('locked');
      expect(await touch()).toMatchObject({
        ok: false,
        code: 'door_locked',
        detail: expect.stringContaining('"unlock": true'),
      });
      expect([states(), touched]).toStrictEqual([['locked'], []]);
    });

    test('says why it could not be written', async () => {
      const { touch, stub, touched } = atDoor('closed');
      stub.doors = { ok: false, error: 'stale_version' };
      expect(await touch()).toMatchObject({ ok: false, code: 'stale_version' });
      expect(touched).toStrictEqual([]);
    });
  });

  test('says the attacks the walk met, as the table reads them, so that they are told', async () => {
    const { run, stub } = setup();
    const line = (visibility: 'all' | 'gm', body: object, kind = 'combat_roll') =>
      ({ actor: { kind: 'ai_gm' }, kind, visibility, body }) as never;
    const cost = { version: 9, cost: 5 };
    stub.move = {
      ok: true,
      ...cost,
      provoked: [
        line('all', { who: { name: 'Rana' }, outcome: 'hit', damage: { total: 8 } }),
        line('gm', { who: { name: 'Sombra' }, outcome: 'miss' }),
        line('all', { who: null, outcome: 'miss' }),
        line('all', { what: 'condition_on' }, 'combat_effect'),
      ],
    };
    const go = () => run(context(), call('move_token', { tokenId: T1, x: 5, y: 1 }));
    const result = await go();
    expect(result.data).toStrictEqual({
      ...cost,
      attackedOnTheWay:
        '[{"by":"Rana","outcome":"hit","damage":8},{"by":"a creature not seen","outcome":"miss","damage":0}]',
      note: 'narrate these attacks too: whoever walked is still up, and went on to where it stands now. You do not know the hit points it has left: tell no number of them',
    });
    stub.move = { ok: true, ...cost, provoked: [] };
    expect((await go()).data).toStrictEqual(cost);
  });

  test.each(['down', 'dying', 'dead'])('says who walked fell to them: %s', async (what) => {
    const { run, stub } = setup();
    const line = (kind: string, body: object) =>
      ({ actor: { kind: 'ai_gm' }, kind, visibility: 'all', body }) as never;
    stub.move = {
      ok: true,
      version: 9,
      cost: 5,
      provoked: [
        line('combat_roll', { who: { name: 'Rana' }, outcome: 'hit', damage: { total: 8 } }),
        line('combat_effect', { what }),
      ],
    };
    const result = await run(context(), call('move_token', { tokenId: T1, x: 5, y: 1 }));
    expect(result.data).toMatchObject({
      fell: what,
      note: 'narrate these attacks too, and that they bring down whoever walked: it lies at 0 hit points where it stopped and does nothing more in this turn',
    });
  });

  test('says no reason when there was none to see', async () => {
    const { run, stub } = setup();
    stub.move = walked({ x: 2, y: 1, why: null });
    const result = await run(context(), call('move_token', { tokenId: T1, x: 5, y: 1 }));
    expect(result.ok && result.data).toStrictEqual({
      version: 9,
      cost: 5,
      stopped: true,
      stoppedAtX: 2,
      stoppedAtY: 1,
    });
  });
});

describe('move_token', () => {
  test('hands the key of its call to the move, so that what the walk provokes hangs from it', async () => {
    const { run, keys } = setup();
    await run(
      { ...context(), callKey: 'step:1:0' },
      call('move_token', { tokenId: T1, x: 3, y: 1 }),
    );
    await run(context(), call('move_token', { tokenId: T1, x: 2, y: 1 }));
    expect(keys).toStrictEqual(['step:1:0', undefined]);
  });

  test('walks through the cells of allies, which only enemies block', async () => {
    const ally = (n: number, x: number, y: number) =>
      boardToken({ id: `a0000000-0000-4000-8000-00000000010${n}`, x, y, label: `Ally ${n}` });
    const { run, boards } = setup({
      tokens: [boardToken({ id: T1, x: 0, y: 0 }), ally(1, 1, 0), ally(2, 0, 1), ally(3, 1, 1)],
    });
    const result = await run(context(), call('move_token', { tokenId: T1, x: 2, y: 2 }));
    expect(result).toMatchObject({ ok: true });
    expect(boards.board.tokens.find((token) => token.id === T1)).toMatchObject({ x: 2, y: 2 });
  });

  test('tells whom the party sees because of the walk, by the name the players read', async () => {
    const other = (id: string, label: string, y: number) =>
      boardToken({ id, side: 'neutral', ownerId: null, x: 4, y, label, visibleToParty: false });
    const { run } = setup(
      {
        tokens: [
          boardToken({ id: T1, x: 0, y: 0 }),
          other(T2, 'Odila', 0),
          { ...other(HIDDEN_FOE, 'Sombra', 1), hidden: true },
        ],
      },
      { ...openMap(6, 6), fog: true, ambientLight: 'bright' },
    );
    const first = await run(context(), call('move_token', { tokenId: T1, x: 3, y: 3 }));
    expect(first).toMatchObject({
      ok: true,
      data: { cost: expect.anything(), nowInSight: JSON.stringify([{ id: T2, label: 'Odila' }]) },
    });
    const second = await run(context(), call('move_token', { tokenId: T1, x: 3, y: 4 }));
    expect(second.ok).toBe(true);
    expect(second.data).not.toHaveProperty('nowInSight');
  });

  test('tells of nobody after a walk that is refused, whoever has come into sight meanwhile', async () => {
    const { run, boards, stub } = setup();
    stub.move = { ok: false, error: 'stale_version' };
    const load = boards.load.bind(boards);
    let loads = 0;
    boards.load = async (id) => {
      const loaded = await load(id);
      loads += 1;
      const shown = (token: BoardToken) => ({
        ...token,
        hidden: loads === 1,
        visibleToParty: true,
      });
      return loaded && { ...loaded, tokens: loaded.tokens.map(shown) };
    };
    const result = await run(context(), call('move_token', { tokenId: T1, x: 3, y: 1 }));
    expect(result).toMatchObject({ ok: false, code: 'stale_version' });
  });

  test('keeps what the walk answered when the board is gone right after it', async () => {
    const { run, boards } = setup();
    const load = boards.load.bind(boards);
    const go = call('move_token', { tokenId: T1, x: 3, y: 1 });
    let moved = false;
    const moveToken = boards.moveToken.bind(boards);
    boards.moveToken = async (...args) => {
      moved = true;
      return moveToken(...args);
    };
    boards.load = async (id) => (moved ? null : load(id));
    const result = await run(context(), go);
    expect(result.ok).toBe(true);
    expect(result.data).not.toHaveProperty('nowInSight');
  });

  test('says there is no route to a cell that is taken or cannot be reached', async () => {
    const { run } = setup();
    const taken = await run(context(), call('move_token', { tokenId: T1, x: 4, y: 4 }));
    expect(taken).toMatchObject({ ok: false, code: 'no_route', data: {} });
    expect(taken).not.toHaveProperty('detail');
    const outside = await run(context(), call('move_token', { tokenId: T1, x: 9, y: 9 }));
    expect(outside).toMatchObject({ ok: false, code: 'no_route' });
  });

  test('answers token_not_found for a token that is not on the board', async () => {
    const { run } = setup();
    const result = await run(
      context(),
      call('move_token', { tokenId: 'a0000000-0000-4000-8000-0000000000ff', x: 2, y: 2 }),
    );
    expect(result).toMatchObject({ ok: false, code: 'token_not_found' });
  });

  test('answers board_not_found for a board that is gone or belongs to another campaign', async () => {
    const { run } = setup();
    const args = { tokenId: T1, x: 2, y: 2 };
    const gone = await run(
      context({ boardId: 'b0000000-0000-4000-8000-0000000000ff' }),
      call('move_token', args),
    );
    expect(gone).toMatchObject({ ok: false, code: 'board_not_found' });
    const other = await run(
      context({ campaignId: 'c0000000-0000-4000-8000-0000000000ff' }),
      call('move_token', args),
    );
    expect(other).toMatchObject({ ok: false, code: 'board_not_found' });
  });

  test('answers unavailable for a rule profile this server does not know', async () => {
    const { run } = setup({ profileId: 'house' });
    const result = await run(context(), call('move_token', { tokenId: T1, x: 2, y: 2 }));
    expect(result).toMatchObject({ ok: false, code: 'unavailable', data: {} });
  });

  test('passes on the other errors of the use case by their code, with no extra data', async () => {
    const { run, boards } = setup();
    boards.failNextWrite('stale');
    const stale = await run(context(), call('move_token', { tokenId: T1, x: 2, y: 2 }));
    expect(stale).toStrictEqual({
      id: 'call-1',
      name: 'move_token',
      ok: false,
      code: 'stale_version',
      data: {},
    });
    boards.failNextWrite('unavailable');
    const down = await run(context(), call('move_token', { tokenId: T1, x: 2, y: 2 }));
    expect(down).toMatchObject({ ok: false, code: 'unavailable' });
  });
});

describe('move_token free', () => {
  const rockAndWall = () => {
    let map = withTerrain({ ...openMap(8, 8), fog: false }, { x: 5, y: 5 }, 'impassable');
    for (let y = 0; y < 8; y++) map = withWall(map, { x: 3, y }, { x: 4, y });
    return map;
  };
  const freely = (args: ToolCall['args']) => ({ tokenId: T1, free: true, ...args });

  test('repositions the token through the wall, through the move use case, at no cost', async () => {
    const { run, boards, bodies } = setup({}, rockAndWall());
    const result = await run(context(), call('move_token', freely({ x: 6, y: 1 })));
    expect(result).toStrictEqual({
      id: 'call-1',
      name: 'move_token',
      ok: true,
      data: { version: 8, cost: 0 },
    });
    expect(bodies.move).toStrictEqual([
      { boardId: board().id, tokenId: T1, path: [{ x: 6, y: 1 }], version: 7, free: true },
    ]);
    expect(boards.board.tokens.find((token) => token.id === T1)).toMatchObject({ x: 6, y: 1 });
  });

  test('refuses rock with the rule, and moves nothing', async () => {
    const { run, boards } = setup({}, rockAndWall());
    const result = await run(context(), call('move_token', freely({ x: 5, y: 5 })));
    expect(result).toMatchObject({
      ok: false,
      code: 'move_refused',
      data: { reason: 'impassable_terrain', step: 0 },
    });
    expect(boards.moves).toStrictEqual([]);
  });

  test('needs a cell: beside another token is a walk', async () => {
    const { run, bodies } = setup({}, rockAndWall());
    const result = await run(context(), call('move_token', freely({ near: T2 })));
    expect(result).toMatchObject({ ok: false, code: 'free_needs_cell' });
    expect(bodies.move).toStrictEqual([]);
  });
});

describe('move_token beside another token', () => {
  const near = (tokenId: string, to: string) => call('move_token', { tokenId, near: to });

  test('walks to the cheapest free cell beside the target, through the move use case', async () => {
    const { run, boards, bodies } = setup();
    const result = await run(context(), near(T1, FOE));
    expect(result).toStrictEqual({
      id: 'call-1',
      name: 'move_token',
      ok: true,
      data: { version: 8, cost: 10 },
    });
    expect(bodies.move).toStrictEqual([
      {
        boardId: board().id,
        tokenId: T1,
        path: [
          { x: 2, y: 2 },
          { x: 3, y: 3 },
        ],
        version: 7,
      },
    ]);
    expect(boards.board.tokens.find((token) => token.id === T1)).toMatchObject({ x: 3, y: 3 });
  });

  test('says the token is already beside the target and moves nothing', async () => {
    const { run, bodies } = setup({
      tokens: [
        boardToken({ id: T1, x: 3, y: 3 }),
        boardToken({ id: FOE, side: 'foe', ownerId: null, x: 4, y: 4 }),
      ],
    });
    expect(await run(context(), near(T1, FOE))).toMatchObject({
      ok: false,
      code: 'already_there',
    });
    expect(bodies.move).toStrictEqual([]);
  });

  test('refuses to put a token beside itself', async () => {
    const { run } = setup();
    expect(await run(context(), near(T1, T1))).toMatchObject({
      ok: false,
      code: 'near_itself',
      data: {},
    });
  });

  test('refuses a target that is not on the board', async () => {
    const { run, bodies } = setup();
    const result = await run(context(), near(T1, 'a0000000-0000-4000-8000-0000000000ff'));
    expect(result).toMatchObject({ ok: false, code: 'near_not_found', data: {} });
    expect(bodies.move).toStrictEqual([]);
  });

  test('refuses when no cell beside the target can be reached', async () => {
    const wall = (n: number, x: number, y: number) =>
      boardToken({
        id: `a0000000-0000-4000-8000-00000000020${n}`,
        x,
        y,
        side: 'foe',
        ownerId: null,
      });
    const { run, bodies } = setup({
      tokens: [
        boardToken({ id: T1, x: 5, y: 5 }),
        boardToken({ id: FOE, side: 'foe', ownerId: null, x: 0, y: 0 }),
        wall(1, 1, 0),
        wall(2, 0, 1),
        wall(3, 1, 1),
      ],
    });
    expect(await run(context(), near(T1, FOE))).toMatchObject({
      ok: false,
      code: 'no_route_near',
      data: {},
      detail:
        'every cell beside it is taken or closed off: use an attack that reaches it from here, go for somebody else, or stay put',
    });
    expect(bodies.move).toStrictEqual([]);
  });
});

describe('move_token beside an object', () => {
  const ALTAR = 'b0000000-0000-4000-8000-0000000000a1';
  const altar = (propId = 'altar') => ({
    ...openMap(12, 5),
    props: [
      { id: 'p-other', propId: 'altar', x: 3, y: 4, rotation: 0 as const },
      { id: ALTAR, propId, x: 8, y: 2, rotation: 0 as const },
    ],
  });

  test('walks to the nearest free cell beside it', async () => {
    const { run, boards } = setup({ tokens: [boardToken({ id: T1, x: 1, y: 2 })] }, altar());
    expect(await run(context(), call('move_token', { tokenId: T1, near: ALTAR }))).toMatchObject({
      ok: true,
      data: { cost: 30 },
    });
    expect(boards.board.tokens[0]).toMatchObject({ x: 7, y: 1 });
  });

  test('refuses one that is not in the map or that nobody knows the size of', async () => {
    const tokens = [boardToken({ id: T1, x: 1, y: 2 })];
    for (const map of [openMap(12, 5), altar('gone')]) {
      const { run } = setup({ tokens }, map);
      expect(await run(context(), call('move_token', { tokenId: T1, near: ALTAR }))).toMatchObject({
        ok: false,
        code: 'near_not_found',
      });
    }
  });
});

describe('move_token with others along', () => {
  const T3 = 'a0000000-0000-4000-8000-000000000033';
  const T4 = 'a0000000-0000-4000-8000-000000000034';
  const group = () => [
    boardToken({ id: T1, label: 'Mara', x: 1, y: 0 }),
    boardToken({ id: T2, label: 'Bruno', x: 0, y: 0 }),
    boardToken({ id: T3, label: 'Runa', x: 2, y: 0 }),
  ];
  const go = (args: ToolCall['args'] = {}) =>
    call('move_token', { tokenId: T1, x: 9, y: 0, withIds: [T2, T3], ...args });
  const cells = (boards: ReturnType<typeof setup>['boards']) =>
    boards.board.tokens.map(({ x, y }) => `${x},${y}`);

  test('takes each to the side of the first, and tells who came', async () => {
    const { run, boards, keys } = setup({ tokens: group() }, openMap(12, 2));
    const result = await run(context({ callKey: 'step:1:0' }), go());
    expect(result).toMatchObject({ ok: true, data: { cost: 40, came: 'Bruno, Runa' } });
    expect(result.data).not.toHaveProperty('leftBehind');
    expect(cells(boards)).toStrictEqual(['9,0', '8,0', '8,1']);
    expect(keys).toStrictEqual(['step:1:0', `step:1:0:${T2}:${T1}`, `step:1:0:${T3}:${T1}`]);
  });

  test('leaves the walks without a key when the call has none', async () => {
    const { run, keys } = setup({ tokens: group() }, openMap(12, 2));
    await run(context(), go());
    expect(keys).toStrictEqual([undefined, undefined, undefined]);
  });

  test('queues behind those who came when there is no room beside the first', async () => {
    const { run, boards } = setup({ tokens: group() }, openMap(10, 1));
    expect(await run(context(), go())).toMatchObject({ ok: true, data: { came: 'Bruno, Runa' } });
    expect(cells(boards)).toStrictEqual(['9,0', '8,0', '7,0']);
  });

  test('brings the others to one that is there already', async () => {
    const { run, boards } = setup({ tokens: group() }, openMap(12, 1));
    const result = await run(context(), go({ x: 1 }));
    expect(result).toMatchObject({ ok: true, data: { came: 'Bruno, Runa' } });
    expect(cells(boards)).toStrictEqual(['1,0', '0,0', '2,0']);
  });

  test('tells who could not follow, and names the first only once', async () => {
    const { run, boards } = setup({ tokens: group() }, openMap(12, 2));
    const result = await run(context(), go({ withIds: [T1, T4, T2] }));
    expect(result).toMatchObject({ ok: true, data: { came: 'Bruno', leftBehind: T4 } });
    expect(boards.board.tokens[0]).toMatchObject({ x: 9, y: 0 });
  });

  test('does not take for come whoever only stands beside another who stayed', async () => {
    const tokens = [
      boardToken({ id: T1, label: 'Mara', x: 5, y: 0 }),
      boardToken({ id: T2, label: 'Bruno', x: 0, y: 0 }),
      boardToken({ id: T3, label: 'Runa', x: 1, y: 0 }),
    ];
    const { run } = setup({ tokens }, withWall(openMap(12, 1), { x: 3, y: 0 }, { x: 4, y: 0 }));
    const result = await run(context(), go());
    expect(result).toMatchObject({ ok: true, data: { leftBehind: 'Bruno, Runa' } });
    expect(result.data).not.toHaveProperty('came');
  });

  test('names by their id those who follow no more when the board is gone', async () => {
    const { run, boards } = setup({ tokens: group() }, openMap(12, 2));
    const load = boards.load.bind(boards);
    boards.load = async (id) => (boards.board.tokens[0]?.x === 9 ? null : load(id));
    const result = await run(context(), go());
    expect(result).toMatchObject({ ok: true, data: { leftBehind: `${T2}, ${T3}` } });
  });

  test('nobody follows a first one that was refused or stopped on the way', async () => {
    const refused = setup({ tokens: group() }, openMap(12, 2));
    expect(await refused.run(context(), go({ x: 0 }))).toMatchObject({
      ok: false,
      code: 'no_route',
    });
    expect(refused.bodies.move).toStrictEqual([]);
    const stopped = setup({ tokens: group() }, openMap(12, 2));
    stopped.stub.move = { ok: true, version: 8, cost: 5, stopped: { x: 3, y: 0, why: null } };
    const result = await stopped.run(context(), go());
    expect(result).toMatchObject({ ok: true, data: { stopped: true } });
    expect(result.data).not.toHaveProperty('came');
    expect(stopped.bodies.move).toHaveLength(1);
  });

  test('says who was stopped on the way or refused, and tries no other place for them', async () => {
    const unfinished: Walked[] = [
      { ok: true, version: 10, cost: 5, stopped: { x: 6, y: 0, why: null } },
      { ok: false, error: 'stale_version' },
    ];
    for (const last of unfinished) {
      const tokens = [
        boardToken({ id: T1, label: 'Mara', x: 1, y: 0 }),
        boardToken({ id: T2, label: 'Bruno', x: 5, y: 0 }),
        boardToken({ id: T3, label: 'Runa', x: 8, y: 0 }),
      ];
      const { run, stub, bodies } = setup({ tokens }, openMap(12, 2));
      const replies: Walked[] = [
        { ok: true, version: 8, cost: 40 },
        { ok: true, version: 9, cost: 5 },
        last,
      ];
      stub.moves = () => replies.shift() as Walked;
      const result = await run(context(), go());
      expect(result).toMatchObject({ ok: true, data: { came: 'Bruno', leftBehind: 'Runa' } });
      expect(bodies.move).toHaveLength(3);
    }
  });

  test('the others walk through the door the first has opened', async () => {
    const door = { kind: 'door', state: 'locked' } as const;
    const map = withEdge(openMap(12, 1), { x: 3, y: 0 }, { x: 4, y: 0 }, door);
    const { run, boards } = setup({ tokens: group() }, map);
    const result = await run(context(), go({ unlock: true }));
    expect(result).toMatchObject({ ok: true, data: { openedDoors: 1, came: 'Bruno, Runa' } });
    expect(cells(boards)).toStrictEqual(['9,0', '8,0', '10,0']);
  });

  test('in a combat moves nobody: each walks in its turn', async () => {
    const { run, stub, bodies } = setup({ tokens: group() }, openMap(12, 2));
    stub.fighting = true;
    expect(await run(context(), go())).toMatchObject({
      ok: false,
      code: 'one_by_one',
      detail: 'in a combat each one walks in its own turn: send the call again with no "withIds"',
    });
    expect(bodies.move).toStrictEqual([]);
  });
});

describe('go_to_place', () => {
  const whereNote =
    'they stand where the board shows them now, and have gone no further: if they said they went further in, call move_token for each before you tell it';
  const PLACE = KNOWN_PLACE;
  const go = () => call('go_to_place', { placeId: PLACE });

  test('takes the party to the place from the board of the turn, as the game master', async () => {
    const { run, bodies, stub } = setup();
    stub.travel = { ok: true, boardId: 'b-new', created: true, moved: 3 };
    expect(await run(context(), go())).toStrictEqual({
      id: 'call-1',
      name: 'go_to_place',
      ok: true,
      data: { boardId: 'b-new', created: true, moved: 3, whereNote },
    });
    expect(bodies.travel).toStrictEqual([[GM, BOARD_CAMPAIGN, board().id, PLACE, []]]);
  });

  describe('by a side of the map', () => {
    const leave = (leaveBy: string) => call('go_to_place', { placeId: PLACE, leaveBy });
    const tokens = () => [
      boardToken({ id: T2, side: 'foe', ownerId: null, x: 4, y: 0 }),
      boardToken({ id: T1, label: 'Mara', x: 4, y: 4 }),
    ];
    const trip = { ok: true, boardId: 'b-new', created: false, moved: 1 } as const;

    test.each([
      ['north', { x: 3, y: 0 }],
      ['south', { x: 4, y: 8 }],
      ['east', { x: 8, y: 4 }],
      ['west', { x: 0, y: 4 }],
    ])('whoever leads walks to the %s first', async (side, at) => {
      const { run, boards, bodies, stub } = setup({ tokens: tokens() }, openMap(9, 9));
      stub.travel = trip;
      expect(await run(context(), leave(side))).toMatchObject({ ok: true });
      expect(boards.board.tokens[1]).toMatchObject(at);
      expect(bodies.travel).toHaveLength(1);
    });

    test('goes back by the way the party knows, whatever side it is said to be', async () => {
      const map = { ...openMap(9, 9), passages: [{ to: 'b-new', x: 8, y: 6 }] };
      for (const side of ['north', 'inside']) {
        const { run, boards, stub } = setup({ tokens: tokens() }, map);
        Object.assign(stub, { travel: trip, known: 'b-new' });
        expect(await run(context(), leave(side))).toMatchObject({ ok: true });
        expect(boards.board.tokens[1]).toMatchObject({ x: 8, y: 6 });
      }
    });

    test('takes the side when the way to the place it knows is not on this map', async () => {
      const { run, boards, stub } = setup({ tokens: tokens() }, openMap(9, 9));
      Object.assign(stub, { travel: trip, known: 'b-new' });
      await run(context(), leave('south'));
      expect(boards.board.tokens[1]).toMatchObject({ x: 4, y: 8 });
    });

    test('walks nowhere when they leave from the inside', async () => {
      const { run, bodies, stub } = setup({ tokens: tokens() }, openMap(9, 9));
      stub.travel = trip;
      expect(await run(context(), leave('inside'))).toMatchObject({ ok: true });
      expect(bodies.move).toStrictEqual([]);
    });

    test('goes on when it stands there already, nobody leads or they flee a combat', async () => {
      const [foe, hero] = tokens() as [BoardToken, BoardToken];
      for (const [present, fighting] of [
        [[foe, { ...hero, x: 3, y: 0 }], false],
        [[foe], false],
        [[foe, hero], true],
      ] as const) {
        const { run, bodies, stub } = setup({ tokens: [...present] }, openMap(9, 9));
        Object.assign(stub, { travel: trip, fighting });
        expect(await run(context(), leave('north'))).toMatchObject({ ok: true });
        expect(bodies.move).toStrictEqual([]);
        expect(bodies.travel).toHaveLength(1);
      }
    });

    test('leaves it to the trip to say that the board is gone', async () => {
      const { run, boards, bodies, stub } = setup({ tokens: tokens() }, openMap(9, 9));
      stub.travel = trip;
      boards.load = async () => null;
      expect(await run(context(), leave('north'))).toMatchObject({ ok: true });
      expect(bodies.travel).toHaveLength(1);
    });

    test('goes on when the walk is refused, and stays when something stops it', async () => {
      const refused = setup({ tokens: tokens() }, openMap(9, 9));
      Object.assign(refused.stub, { travel: trip, move: { ok: false, error: 'stale_version' } });
      expect(await refused.run(context(), leave('north'))).toMatchObject({ ok: true });
      const { run, bodies, stub } = setup({ tokens: tokens() }, openMap(9, 9));
      stub.move = { ok: true, version: 8, cost: 5, stopped: { x: 4, y: 2, why: null } };
      expect(await run(context(), leave('north'))).toMatchObject({
        ok: false,
        code: 'stopped_on_the_way',
        data: { stopped: true, stoppedAtX: 4, stoppedAtY: 2 },
        detail:
          'the party was stopped before it left this map: narrate what stopped it, and that it is here still',
      });
      expect(bodies.travel).toStrictEqual([]);
    });
  });

  test('brings along the people of the story the model names', async () => {
    const { run, bodies } = setup();
    await run(context(), call('go_to_place', { placeId: PLACE, companionIds: ['mara'] }));
    expect(bodies.travel).toStrictEqual([[GM, BOARD_CAMPAIGN, board().id, PLACE, ['mara']]]);
  });

  test('tells the model how many foes and people are there, and how many found no room', async () => {
    const { run, stub } = setup();
    stub.travel = {
      ok: true,
      boardId: 'b-new',
      created: true,
      moved: 3,
      prepared: { hiddenFoes: 2, missingFoes: 1, people: 3, missingPeople: 0 },
    };
    expect((await run(context(), go())).data).toStrictEqual({
      boardId: 'b-new',
      created: true,
      moved: 3,
      whereNote,
      hiddenFoes: 2,
      missingFoes: 1,
      people: 3,
      missingPeople: 0,
    });
  });

  test('tells the model when the party could not be brought along', async () => {
    const { run, stub } = setup();
    stub.travel = { ok: true, boardId: 'b-new', created: false, moved: 0, stayed: 'no_party' };
    expect(await run(context(), go())).toMatchObject({
      ok: true,
      data: { boardId: 'b-new', created: false, moved: 0, stayed: 'no_party' },
    });
  });

  test('refuses by the code of the reason, and says how to go further into where they are already', async () => {
    const { run, stub } = setup();
    stub.travel = { ok: false, error: 'already_here' };
    expect(await run(context(), go())).toStrictEqual({
      id: 'call-1',
      name: 'go_to_place',
      ok: false,
      code: 'already_here',
      data: {},
      detail:
        'the party is in that place already: whoever goes further into it walks there with move_token',
    });
  });

  test('says that the map was asked for, so that the story sets out instead of stopping', async () => {
    const { run, stub } = setup();
    stub.travel = { ok: false, error: 'place_has_no_map' };
    expect(await run(context(), go())).toStrictEqual({
      id: 'call-1',
      name: 'go_to_place',
      ok: false,
      code: 'place_has_no_map',
      data: {},
      detail:
        'the table has been asked for its map and the party will arrive once it is there: narrate that they set out, not that they arrive, with no word of the map or the table, and do not call it again',
    });
  });
});

describe('an effect with dice', () => {
  const landed = { ok: true as const, result: {} };

  test.each([
    ['heal', 'Curación: Aldara', { kind: 'heal', tokenId: T1, amount: 19 }],
    [
      'apply_damage',
      'Daño: Aldara',
      { kind: 'damage', tokenId: T1, amount: 19, damageTypeId: null },
    ],
  ])(
    '%s is rolled by the server, before the table, and lands with what came out',
    async (name, purpose, effect) => {
      const { run, bodies, combat } = setup();
      combat.answers.effect = landed as never;
      const args = { tokenId: T1, dice: '1d20+5' };
      expect(await run(context({ callKey: 'k' }), call(name, args))).toMatchObject({ ok: true });
      await run(
        context({ callKey: 'k' }),
        call('request_roll', { characterId: 'x', dice: '1d20', reason: 'x' }),
      );
      expect(bodies.roll[0]).toStrictEqual({
        campaignId: BOARD_CAMPAIGN,
        spec: '1d20+5',
        purpose,
        requestKey: await uuidFromKey(webCryptoSha256, 'k:dice', 0),
      });
      expect(bodies.roll[1]).toMatchObject({
        requestKey: await uuidFromKey(webCryptoSha256, 'k', 0),
      });
      expect(combat.calls).toStrictEqual([
        { method: 'effect', args: [BOARD_CAMPAIGN, 'k', effect] },
      ]);
    },
  );

  test('gives at least one, and a fixed amount rolls nothing', async () => {
    const { run, bodies, combat } = setup();
    combat.answers.effect = landed as never;
    await run(context(), call('heal', { tokenId: T1, dice: '1d20-30' }));
    await run(context(), call('heal', { tokenId: T1, amount: 4 }));
    expect(combat.calls.map(({ args }) => args[2])).toMatchObject([{ amount: 1 }, { amount: 4 }]);
    expect(bodies.roll).toHaveLength(1);
  });

  test('is not rolled in sight for a token the group does not see, nor lands when the dice are wrong', async () => {
    const { run, bodies, combat } = setup({
      tokens: [boardToken({ id: T1, side: 'foe', ownerId: null, hidden: true })],
    });
    expect(await run(context(), call('heal', { tokenId: T1, dice: '1d8' }))).toMatchObject({
      ok: false,
      code: 'token_hidden',
      detail:
        'the group does not see it, and dice are rolled in sight: send the average of the dice as "amount"',
    });
    expect(bodies.roll).toStrictEqual([]);
    const seen = setup();
    expect(await seen.run(context(), call('heal', { tokenId: T1, dice: 'nada' }))).toMatchObject({
      ok: false,
      code: 'invalid_spec',
    });
    expect([...combat.calls, ...seen.combat.calls]).toStrictEqual([]);
  });

  test('of a creature that rolls a check stays as it is', async () => {
    const { run, bodies, combat } = setup();
    await run(context(), call('creature_roll', { tokenId: T1, dice: '1d20', reason: 'Sigilo' }));
    expect(bodies.roll).toStrictEqual([]);
    expect(combat.calls).toMatchObject([{ method: 'effect' }]);
  });
});

describe('request_roll', () => {
  const args = { characterId: 'ch1', dice: '1d20+5>=15', reason: 'Stealth check' };

  test('rolls through the roll use case, as a public roll by default, and reports the result', async () => {
    const { run, rolls, bodies } = setup();
    const result = await run(context(), call('request_roll', args));
    expect(result).toStrictEqual({
      id: 'call-1',
      name: 'request_roll',
      ok: true,
      data: {
        rollId: '00000000-0000-4000-8000-000000000001',
        visibility: 'public',
        total: 19,
        success: true,
      },
    });
    expect(bodies.roll).toStrictEqual([
      {
        campaignId: BOARD_CAMPAIGN,
        spec: '1d20+5>=15',
        purpose: 'Stealth check',
        requestKey: KEY,
      },
    ]);
    expect(rolls.rows).toHaveLength(1);
    expect(rolls.rows[0]).toMatchObject({ actor_id: GM, purpose: 'Stealth check' });
  });

  test('leaves the saving throws against death of a combat to the server', async () => {
    const save = call('request_roll', { ...args, check: 'death', dice: '1d20' });
    const fought = setup();
    fought.stub.fighting = true;
    expect(await fought.run(context(), save)).toStrictEqual({
      id: 'call-1',
      name: 'request_roll',
      ok: false,
      code: 'rolled_by_the_server',
      data: {},
      detail:
        'the server rolls the saving throw against death of whoever is dying as its turn comes, and counts it: roll none, and if the player asks, tell only how whoever is dying looks. If the player said that their turn is over, call end_turn',
    });
    expect(fought.bodies.roll).toStrictEqual([]);
    expect((await fought.run(context(), call('request_roll', args))).ok).toBe(true);
    expect((await setup().run(context(), save)).ok).toBe(true);
  });

  test('a roll the model hides is sealed: the model is told there is no result yet', async () => {
    const { run, bodies } = setup();
    const result = await run(context(), call('request_roll', { ...args, visibility: 'gm' }));
    expect(result).toStrictEqual({
      id: 'call-1',
      name: 'request_roll',
      ok: true,
      data: { rollId: ROLL_ID, visibility: 'gm', total: null, success: null },
    });
    expect(bodies.roll[0]).toMatchObject({ visibility: 'gm' });
  });

  test.each([
    ['the character', 'ch1'],
    ['the token', T1],
  ])('says who rolls, named by %s', async (_, characterId) => {
    const { run, bodies } = setup({
      tokens: [
        boardToken({ id: FOE, side: 'foe', label: 'Falsa', characterId: 'ch1' }),
        boardToken({ id: T1, characterId: 'ch1' }),
      ],
    });
    await run(context(), call('request_roll', { ...args, check: 'str', characterId }));
    expect(bodies.roll[0]).toMatchObject({ purpose: 'Aldara: Stealth check' });
  });

  describe('of a character with a sheet', () => {
    const seated = { tokens: [boardToken({ id: T1, characterId: 'ch1' })] };

    test('adds the bonus of the sheet to a check, in the place of the one the model sent', async () => {
      const { run, bodies, sheets } = setup(seated);
      const sent = { ...args, dice: '2d20kh1+9>=15', check: 'athletics' };
      expect((await run(context(), call('request_roll', sent))).ok).toBe(true);
      expect(bodies.roll).toMatchObject([{ spec: '2d20kh1+3>=15' }]);
      expect(sheets).toStrictEqual([['srd-5.2', 'ch1']]);
    });

    test('refuses a check the sheet does not have, and names those it has', async () => {
      const { run, bodies } = setup(seated);
      const result = await run(context(), call('request_roll', { ...args, check: 'cooking' }));
      expect(result).toMatchObject({
        ok: false,
        code: 'unknown_check',
        detail: '"check" is one of athletics, str',
      });
      expect(bodies.roll).toStrictEqual([]);
    });

    test('refuses the d20 of a check that does not say of what', async () => {
      const { run, bodies } = setup(seated);
      const result = await run(context(), call('request_roll', args));
      expect(result).toMatchObject({
        ok: false,
        code: 'check_missing',
        detail: expect.stringContaining('send in "check" what it is of'),
      });
      expect(bodies.roll).toStrictEqual([]);
    });

    test('rolls any other dice as they come, without reading the sheet', async () => {
      const { run, bodies, sheets } = setup(seated);
      await run(context(), call('request_roll', { ...args, dice: '2d6+1' }));
      expect(bodies.roll).toMatchObject([{ spec: '2d6+1' }]);
      expect(sheets).toStrictEqual([]);
    });
  });

  test('rolls as it comes the check of somebody with no sheet', async () => {
    const { run, bodies, sheets } = setup();
    await run(context(), call('request_roll', { ...args, check: 'athletics', characterId: T1 }));
    expect(bodies.roll).toMatchObject([{ spec: '1d20+5>=15' }]);
    expect(sheets).toStrictEqual([]);
  });

  test('rolls with the reason alone when there is no board to look for who rolls on', async () => {
    const { run, bodies } = setup();
    await run(context({ boardId: 'gone' }), call('request_roll', { ...args, characterId: T1 }));
    expect(bodies.roll).toMatchObject([{ purpose: 'Stealth check' }]);
  });

  test('leaves the name out when it does not fit with the reason', async () => {
    const { run, bodies } = setup();
    const go = (length: number) =>
      run(
        context(),
        call('request_roll', { ...args, characterId: T1, reason: 'x'.repeat(length) }),
      );
    await go(72);
    await go(73);
    expect(bodies.roll).toMatchObject([
      { purpose: `Aldara: ${'x'.repeat(72)}` },
      { purpose: 'x'.repeat(73) },
    ]);
  });

  test('accepts a reason of exactly 80 characters, counted in characters and not in bytes', async () => {
    const { run } = setup();
    const result = await run(context(), call('request_roll', { ...args, reason: '🎲'.repeat(80) }));
    expect(result.ok).toBe(true);
  });

  test('refuses a reason of 81 characters, saying so to the model only', async () => {
    const { run, bodies } = setup();
    const result = await run(context(), call('request_roll', { ...args, reason: '🎲'.repeat(81) }));
    expect(result).toStrictEqual({
      id: 'call-1',
      name: 'request_roll',
      ok: false,
      code: 'reason_too_long',
      data: {},
      detail: 'reason must be at most 80 characters',
    });
    expect(bodies.roll).toStrictEqual([]);
  });
});

describe('break_wall', () => {
  const HOLE = { x: 0, y: 0, toX: 1, toY: 0 };
  const shut = () =>
    withEdge(openMap(6, 1), { x: 0, y: 0 }, { x: 1, y: 0 }, { kind: 'door', state: 'locked' });

  test('takes away what stands between two cells, for everybody', async () => {
    const { boards, run } = setup({}, shut());
    expect(await run(context(), call('break_wall', HOLE))).toMatchObject({
      name: 'break_wall',
      ok: true,
      data: { version: boards.board.version },
    });
    expect(boards.board.map.edges).toStrictEqual(openMap(6, 1).edges);
    expect(boards.saves).toBe(1);
  });

  test('is as wide as it is asked', async () => {
    const tall = [0, 1, 2, 3].reduce(
      (map, y) => withEdge(map, { x: 1, y }, { x: 2, y }, { kind: 'wall' }),
      openMap(5, 5),
    );
    const walls = async (wide: boolean) => {
      const { boards, run } = setup({}, tall);
      await run(context(), call('break_wall', { x: 1, y: 1, toX: 2, toY: 1, wide }));
      return boards.board.map.edges.vertical.filter(({ kind }) => kind === 'wall').length;
    };
    expect([await walls(false), await walls(true)]).toStrictEqual([3, 1]);
  });

  test('says when there is nothing to break, no board or no way to write it', async () => {
    const { boards, run, stub } = setup({}, openMap(6, 1));
    const nothing = await run(context(), call('break_wall', HOLE));
    expect(nothing).toMatchObject({ ok: false, code: 'no_wall', data: {} });
    expect(nothing).toHaveProperty('detail', expect.stringContaining('6 cells'));
    expect(boards.saves).toBe(0);
    const lost = await run({ ...context(), boardId: 'nowhere' }, call('break_wall', HOLE));
    expect(lost).toMatchObject({ ok: false, code: 'board_not_found' });
    stub.doors = { ok: false, error: 'stale_version' };
    const walled = setup({}, shut());
    walled.stub.doors = stub.doors;
    expect(await walled.run(context(), call('break_wall', HOLE))).toMatchObject({
      ok: false,
      code: 'stale_version',
    });
  });
});

describe('reveal', () => {
  test('shows a hidden token through the patch use case at the version it read', async () => {
    const { run, boards, bodies } = setup();
    const result = await run(context(), call('reveal', { tokenId: HIDDEN_FOE }));
    expect(result).toStrictEqual({
      id: 'call-1',
      name: 'reveal',
      ok: true,
      data: { version: 8 },
    });
    expect(bodies.patch).toStrictEqual([
      { boardId: board().id, tokenId: HIDDEN_FOE, version: 7, hidden: false },
    ]);
    expect(boards.board.tokens.find((token) => token.id === HIDDEN_FOE)?.hidden).toBe(false);
  });

  test('refuses a token that is not hidden, and writes nothing', async () => {
    const { run, bodies } = setup();
    const result = await run(context(), call('reveal', { tokenId: FOE }));
    expect(result).toMatchObject({ ok: false, code: 'not_hidden' });
    expect(bodies.patch).toStrictEqual([]);
  });

  test('refuses a board that is not there or belongs to another campaign', async () => {
    const { run, bodies } = setup();
    expect(
      await run(
        context({ boardId: 'f0000000-0000-4000-8000-000000000009' }),
        call('reveal', { tokenId: HIDDEN_FOE }),
      ),
    ).toMatchObject({ ok: false, code: 'board_not_found' });
    expect(
      await run(context({ campaignId: 'other' }), call('reveal', { tokenId: HIDDEN_FOE })),
    ).toMatchObject({ ok: false, code: 'board_not_found' });
    expect(bodies.patch).toStrictEqual([]);
  });

  test('is refused by the use case for a person who does not run the campaign', async () => {
    const { run, boards } = setup();
    const result = await run(context({ userId: 'u1' }), call('reveal', { tokenId: HIDDEN_FOE }));
    expect(result).toMatchObject({ ok: false });
    expect(boards.board.tokens.find((token) => token.id === HIDDEN_FOE)?.hidden).toBe(true);
  });
});

describe('spawn_token', () => {
  const rufo = { side: 'neutral', label: 'Rufo', x: 3, y: 3 };

  test('goes through the use case that puts tokens on the board of the turn', async () => {
    const { run } = setup();
    expect(await run(context(), call('spawn_token', rufo))).toMatchObject({
      ok: false,
      code: 'unavailable',
    });
  });

  test('finds no board of another campaign', async () => {
    const { run } = setup();
    expect(await run(context({ campaignId: 'c-other' }), call('spawn_token', rufo))).toMatchObject({
      ok: false,
      code: 'board_not_found',
    });
  });
});

describe('rest', () => {
  const rest = (args: ToolCall['args'] = { kind: 'long', day: 4 }) => call('rest', args);

  test('rests the party through the rest use case, as the game master, on the day the call names', async () => {
    const { run, rested } = setup();
    const result = await run(context(), rest({ kind: 'short', day: 4 }));
    expect(result).toStrictEqual({ id: 'call-1', name: 'rest', ok: true, data: { day: 5 } });
    expect(rested).toStrictEqual([
      { userId: GM, body: { campaignId: BOARD_CAMPAIGN, requestKey: KEY, day: 4, kind: 'short' } },
    ]);
  });

  test.each(['nobody_to_rest'] as const)(
    'tells the model why the server refused: %s',
    async (error) => {
      const { run, stub } = setup();
      stub.rest = { ok: false, error };
      expect(await run(context(), rest())).toStrictEqual({
        id: 'call-1',
        name: 'rest',
        ok: false,
        code: error,
        data: {},
      });
    },
  );
});

describe('a tool that nobody runs', () => {
  test('answers not_available_yet and touches nothing', async () => {
    const name = 'sing';
    const { run, boards, rolls, bodies } = setup();
    const result = await run(context(), call(name, { tokenId: T1 }));
    expect(result).toStrictEqual({
      id: 'call-1',
      name,
      ok: false,
      code: 'not_available_yet',
      data: {},
    });
    expect(bodies).toStrictEqual({ move: [], roll: [], patch: [], travel: [] });
    expect(boards.moves).toStrictEqual([]);
    expect(rolls.rows).toStrictEqual([]);
  });
});

describe('search', () => {
  test('looks with the token, under the key of the call, and tells the total and whether it found something', async () => {
    const { run, searching, stub } = setup();
    stub.search = { ok: true, version: 9, total: 17, natural: 15, found: true };
    const result = await run(
      { ...context(), callKey: 'step:1:0' },
      call('search', { tokenId: T1 }),
    );
    expect(result).toStrictEqual({
      id: 'call-1',
      name: 'search',
      ok: true,
      data: { total: 17, found: true },
    });
    expect(searching.calls).toStrictEqual([
      {
        boardId: board().id,
        tokenId: T1,
        requestKey: await uuidFromKey(webCryptoSha256, 'step:1:0', 0),
      },
    ]);
  });

  test('makes a key of its own when the call has none', async () => {
    const { run, searching } = setup();
    await run(context(), call('search', { tokenId: T1 }));
    expect(searching.calls[0]?.requestKey).toBe(KEY);
  });

  test('is refused with the reason the search gave', async () => {
    const { run, stub } = setup();
    stub.search = { ok: false, error: 'nothing_left' };
    expect(await run(context(), call('search', { tokenId: T1 }))).toStrictEqual({
      id: 'call-1',
      name: 'search',
      ok: false,
      code: 'nothing_left',
      data: {},
    });
  });

  test('is refused for a board that is not of the campaign, and looks at nothing', async () => {
    const { run, searching } = setup();
    const result = await run(
      context({ campaignId: 'c0000000-0000-4000-8000-0000000000ff' }),
      call('search', { tokenId: T1 }),
    );
    expect(result).toMatchObject({ ok: false, code: 'board_not_found' });
    expect(searching.calls).toStrictEqual([]);
  });
});

test('tells once, with the next thing that is done, of the spells that broke', async () => {
  const { run, stub } = setup();
  stub.lost = ['Tesa: bless', 'Ilan: web'];
  const refused = await run(context(), call('end_concentration', { characterId: 'c' }));
  expect(refused.data).toStrictEqual({});
  const done = () => run(context(), call('give_item', { characterId: 'c' }));
  expect((await done()).data).toStrictEqual({
    what: 'po',
    concentrationLost: 'Tesa: bless, Ilan: web',
  });
  expect((await done()).data).toStrictEqual({ what: 'po' });
});

test('lets go of a spell for whoever is asked', async () => {
  const { run } = setup();
  expect(await run(context(), call('end_concentration', { characterId: 'c' }))).toMatchObject({
    ok: false,
    code: 'not_concentrating',
  });
});

test('writes down what a spell goes on doing for a token of the board, and for no other', async () => {
  const { run } = setup();
  expect(await run(context(), call('lasting_effect', { tokenId: T1 }))).toMatchObject({
    ok: false,
    code: 'not_concentrating',
  });
  expect(await run(context(), call('lasting_effect', { tokenId: 'nobody' }))).toMatchObject({
    ok: false,
    code: 'token_not_found',
  });
});

test('gives and takes things and coins under a key that is the same when the step is tried again', async () => {
  const { run, awards } = setup();
  const calls = [
    'give_item',
    'take_item',
    'change_coins',
    'cast_spell',
    'recover_magic',
    'use_sorcery_points',
  ].map((name) => call(name, { characterId: 'c' }));
  for (const asked of calls) {
    expect(await run(context({ callKey: 'step' }), asked)).toMatchObject({ ok: true });
  }
  const key = await uuidFromKey(webCryptoSha256, 'step', 0);
  expect(awards.map((asked) => asked.slice(0, 3))).toStrictEqual(
    calls.map((asked) => [context({ callKey: 'step' }), asked, key]),
  );
});

test('casts before the combat only while a foe stands in sight and no combat runs', async () => {
  const foe = boardToken({ id: T2, side: 'foe', x: 3, y: 0, visibleToParty: true });
  const beforeCombat = async (tokens: BoardToken[], fighting = false, over = {}) => {
    const { run, awards, stub } = setup({ tokens });
    stub.fighting = fighting;
    await run(context(over), call('cast_spell', { characterId: 'c', spellId: 'fireball' }));
    return awards[0]?.[3];
  };
  const hero = boardToken({ id: T1, x: 0, y: 0 });
  expect(await beforeCombat([hero, foe])).toBe(true);
  expect(await beforeCombat([hero, foe], true)).toBe(false);
  expect(await beforeCombat([hero])).toBe(false);
  expect(await beforeCombat([hero, { ...foe, visibleToParty: false }])).toBe(false);
  const elsewhere = { campaignId: 'c0000000-0000-4000-8000-0000000000ff' };
  expect(await beforeCombat([hero, foe], false, elsewhere)).toBe(false);
});

describe('a spell that the server casts whole', () => {
  const HERO = 'c1';
  const hero = boardToken({ id: T1, characterId: HERO, x: 0, y: 0 });
  const copy = boardToken({ id: T2, characterId: HERO, copyOf: T1, x: 1, y: 0 });
  const spell = (id: string, kind: 'heal' | 'save') => ({ id, effect: { kind } }) as DirectSpell;
  const casting = (fighting: boolean) => {
    const made = setup({ tokens: [copy, hero] });
    made.stub.fighting = fighting;
    made.spells.known.set('fireball', spell('fireball', 'save'));
    made.spells.known.set('cure-wounds', spell('cure-wounds', 'heal'));
    const cast = (args: object, over: Partial<ToolContext> = { callKey: 'step' }) =>
      made.run(context(over), call('cast_spell', { characterId: HERO, ...args }));
    return { ...made, cast };
  };

  test('is an act of the combat, with nothing else to send', async () => {
    const { cast, combat, awards, spells } = casting(true);
    const told = { spellId: 'fireball', level: 4, saves: [] };
    combat.answers.act = { ok: true, round: 1, position: 2, cast: told };
    expect(await cast({ spellId: 'fireball', level: 4, x: 3, y: 0 })).toStrictEqual({
      ok: true,
      id: 'call-1',
      name: 'cast_spell',
      data: {
        round: 1,
        position: 2,
        cast: JSON.stringify(told),
        note: 'the slot, the action and the hit points are written already: narrate it, and send no other call for them',
      },
    });
    await cast({ spellId: 'fireball', targetIds: [FOE] }, {});
    const at = [BOARD_CAMPAIGN, 'step', T1];
    expect(combat.calls).toStrictEqual([
      {
        method: 'act',
        args: [...at, { kind: 'cast', spellId: 'fireball', slotLevel: 4, point: { x: 3, y: 0 } }],
      },
      {
        method: 'act',
        args: [BOARD_CAMPAIGN, KEY, T1, { kind: 'cast', spellId: 'fireball', targetIds: [FOE] }],
      },
    ]);
    expect(spells.asked[0]).toStrictEqual({
      campaignId: BOARD_CAMPAIGN,
      characterId: HERO,
      spellId: 'fireball',
      level: 4,
      metamagic: undefined,
    });
    expect(awards).toStrictEqual([]);
  });

  test('keeps off the group only when it is told to', async () => {
    const { cast, combat } = casting(true);
    await cast({ spellId: 'fireball', sparesFriends: true });
    await cast({ spellId: 'fireball' });
    expect(combat.calls.map(({ args }) => args.at(-1))).toStrictEqual([
      { kind: 'cast', spellId: 'fireball', sparesFriends: true },
      { kind: 'cast', spellId: 'fireball' },
    ]);
  });

  test('sends a cell that is half said, for the act to refuse it', async () => {
    const { cast, combat } = casting(true);
    await cast({ spellId: 'fireball', x: 3 });
    await cast({ spellId: 'fireball', y: 2 });
    await cast({ spellId: 'fireball' });
    const points = combat.calls.map(({ args }) => (args.at(-1) as { point?: object }).point);
    expect(points).toEqual([{ x: 3 }, { y: 2 }, undefined]);
  });

  test('says the cells from which it can be cast when it would catch a friend', async () => {
    const { cast, combat } = casting(true);
    const from = [
      { x: 10, y: 6 },
      { x: 9, y: 6 },
    ];
    combat.answers.act = { ok: false, error: 'friends_there', from };
    expect(await cast({ spellId: 'fireball' })).toMatchObject({
      ok: false,
      data: { cellsThatServe: '10,6 or 9,6' },
    });
    combat.answers.act = { ok: false, error: 'friends_there' };
    expect((await cast({ spellId: 'fireball' })).data).toStrictEqual({});
  });

  test('is told as already done when it was, though its slot is spent', async () => {
    const { cast, combat } = casting(true);
    combat.answers.act = { ok: true, round: 1, position: 2, replayed: true };
    expect(await cast({ spellId: 'spent' })).toMatchObject({ ok: true, data: { replayed: true } });
  });

  test.each([
    ['invalid_request', 'aim it with "targetIds"'],
    ['nobody_there', 'aim it at another cell'],
    ['friends_there', 'ask whether they cast it all the same'],
    ['no_room', 'every cell around there is taken'],
    ['no_slots_left', 'cast no other spell for them'],
    ['no_metamagic', 'cast it without'],
    ['one_slot_a_turn', 'a turn allows one'],
    ['spell_not_ready', 'cast no other spell for them'],
    ['armor_blocks', 'armor it is not trained with'],
    ['at_full_health', 'lacks no hit points'],
  ] as const)('says what to do when it is refused with %s', async (error, detail) => {
    const { cast, combat } = casting(true);
    combat.answers.act = { ok: false, error };
    expect(await cast({ spellId: 'fireball' })).toMatchObject({
      ok: false,
      code: error,
      detail: expect.stringContaining(detail),
    });
  });

  test('heals out of a combat too, and is an effect then', async () => {
    const { cast, combat, awards } = casting(false);
    const told = JSON.stringify({ spellId: 'cure-wounds', heals: [] });
    combat.answers.effect = { ok: true, result: { cast: told } };
    const reply = await cast({ spellId: 'cure-wounds', level: 2, targetIds: [T1] });
    expect(reply).toMatchObject({
      data: { cast: told, note: expect.stringContaining('written already') },
    });
    await cast({ spellId: 'cure-wounds' });
    const asked = { kind: 'cast', tokenId: T1, spellId: 'cure-wounds' };
    expect(combat.calls.map(({ args }) => args)).toStrictEqual([
      [BOARD_CAMPAIGN, 'step', { ...asked, targetIds: [T1], level: 2 }],
      [BOARD_CAMPAIGN, 'step', { ...asked, targetIds: [] }],
    ]);
    combat.answers.effect = { ok: false, error: 'invalid_request' };
    expect(await cast({ spellId: 'cure-wounds' })).toMatchObject({
      detail: expect.stringContaining('aim it with "targetIds"'),
    });
    expect(awards).toStrictEqual([]);
  });

  test('carries the metamagic and the kind of damage it is cast with', async () => {
    const { cast, combat, spells } = casting(true);
    combat.answers.act = { ok: true, round: 1, position: 2, cast: { spellId: 'fireball' } };
    await cast({
      spellId: 'fireball',
      targetIds: [FOE],
      metamagic: 'subtle-spell',
      damageType: 'cold',
    });
    expect(spells.asked[0]).toMatchObject({ metamagic: 'subtle-spell' });
    expect(combat.calls[0]?.args.at(-1)).toMatchObject({
      metamagic: 'subtle-spell',
      damageTypeId: 'cold',
    });
  });

  test('is only paid for when it harms and no combat runs, or when the server does not roll it', async () => {
    const calm = casting(false);
    await calm.cast({ spellId: 'fireball' });
    await calm.cast({ spellId: 'spent' });
    expect(calm.awards).toHaveLength(2);
    const fight = casting(true);
    fight.spells.ready = async () => ({ ok: false, error: 'not_direct' });
    await fight.cast({ spellId: 'shield' });
    expect(fight.awards).toHaveLength(1);
    expect([...calm.combat.calls, ...fight.combat.calls]).toStrictEqual([]);
  });
});
