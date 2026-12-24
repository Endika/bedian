import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import type { ToolCall } from '../../../src/server/ai/gmPorts';
import { createToolRunner, type ToolContext } from '../../../src/server/ai/gmToolRunner';
import type { Walked } from '../../../src/server/ai/moveTool';
import type { TravelReply } from '../../../src/server/ai/placeTravel';
import { succeed } from '../../../src/server/ai/toolResult';
import { createMoveHandler, type Stopped } from '../../../src/server/board/moveHandler';
import { createPatchHandler, type PatchReply } from '../../../src/server/board/patchHandler';
import type { SearchReply } from '../../../src/server/board/searchHandler';
import { uuidFromKey } from '../../../src/server/combat/uuidFromKey';
import type { RollReply } from '../../../src/server/dice/rollHandler';
import { createRollHandler } from '../../../src/server/dice/rollHandler';
import type { ApplyReply } from '../../../src/server/rest/restApply';
import { openMap, withTerrain, withWall } from '../../domain/board/moveFixtures';
import { createFakeAiCombat } from '../../fakes/fakeAiCombat';
import { createFakeRollStore } from '../../fakes/fakeRollStore';
import { createFakeSearch } from '../../fakes/fakeSearch';
import { noRollEvents } from '../../fakes/rollEvents';
import { sequenceRng } from '../../fakes/sequenceRng';
import { board, boardToken, FOE, HIDDEN_FOE, T1, T2, table } from '../board/boardFixtures';

const BOARD_CAMPAIGN = board().campaignId;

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
    roll?: RollReply;
    patch?: PatchReply;
    travel?: TravelReply;
    search?: SearchReply;
    rest?: ApplyReply;
  } = {};
  const searching = createFakeSearch();
  const rested: { userId: string; body: unknown }[] = [];
  const combat = createFakeAiCombat();
  const gifts: unknown[][] = [];
  const awards: unknown[][] = [];
  const run = createToolRunner({
    boards,
    combat,
    award: async (...asked) => {
      awards.push(asked);
      return succeed(asked[1], { what: 'po' });
    },
    giveHomebrew: async (...asked) => {
      gifts.push(asked);
      return succeed(asked[1], { item: 'Botas' });
    },
    sha256: webCryptoSha256,
    movementFor,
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
    search: async (...asked) => {
      const reply = await searching(...asked);
      return stub.search ?? reply;
    },
    move: async (userId, body, key) => {
      bodies.move.push(body);
      keys.push(key);
      return stub.move ?? realMove(userId, body);
    },
    roll: async (userId, body) => {
      bodies.roll.push(body);
      return stub.roll ?? realRoll(userId, body);
    },
  });
  return { boards, rolls, bodies, gifts, awards, stub, run, rng, combat, keys, searching, rested };
}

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

  test('says nothing of it when the walk got to its end', async () => {
    const { run, stub } = setup();
    stub.move = walked(null);
    const result = await run(context(), call('move_token', { tokenId: T1, x: 5, y: 1 }));
    expect(result.ok && result.data).toStrictEqual({ version: 9, cost: 5 });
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

  test('finds the route, moves through the move use case and reports the new version and the cost', async () => {
    const { run, boards, bodies } = setup();
    const result = await run(context(), call('move_token', { tokenId: T1, x: 3, y: 1 }));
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
          { x: 2, y: 1 },
          { x: 3, y: 1 },
        ],
        version: 7,
      },
    ]);
    expect(boards.board.tokens.find((token) => token.id === T1)).toMatchObject({ x: 3, y: 1 });
  });

  test('moves any token, as the game master of the table', async () => {
    const { run, boards } = setup();
    const result = await run(context(), call('move_token', { tokenId: FOE, x: 4, y: 3 }));
    expect(result.ok).toBe(true);
    expect(boards.board.tokens.find((token) => token.id === FOE)).toMatchObject({ x: 4, y: 3 });
  });

  test('refuses a move the rules refuse, with the rule and the step, and moves nothing', async () => {
    const { run, boards } = setup({
      tokens: [boardToken({ id: T1, x: 1, y: 1, speedFeet: 10 })],
    });
    const result = await run(context(), call('move_token', { tokenId: T1, x: 5, y: 1 }));
    expect(result).toStrictEqual({
      id: 'call-1',
      name: 'move_token',
      ok: false,
      code: 'move_refused',
      data: { reason: 'too_far', step: 2 },
    });
    expect(boards.moves).toStrictEqual([]);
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

  test('says there is no route to a cell that is taken or cannot be reached', async () => {
    const { run } = setup();
    const taken = await run(context(), call('move_token', { tokenId: T1, x: 4, y: 4 }));
    expect(taken).toMatchObject({ ok: false, code: 'no_route', data: {} });
    const outside = await run(context(), call('move_token', { tokenId: T1, x: 9, y: 9 }));
    expect(outside).toMatchObject({ ok: false, code: 'no_route' });
  });

  test('says the token is already where it is asked to go', async () => {
    const { run, bodies } = setup();
    const result = await run(context(), call('move_token', { tokenId: T1, x: 1, y: 1 }));
    expect(result).toMatchObject({ ok: false, code: 'already_there' });
    expect(bodies.move).toStrictEqual([]);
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

  test('passes on the other errors of the use case by their code', async () => {
    const { run, stub } = setup({}, rockAndWall());
    stub.move = { ok: false, error: 'stale_version' };
    expect(await run(context(), call('move_token', freely({ x: 6, y: 1 })))).toStrictEqual({
      id: 'call-1',
      name: 'move_token',
      ok: false,
      code: 'stale_version',
      data: {},
    });
  });

  test('needs a cell: beside another token is a walk', async () => {
    const { run, bodies } = setup({}, rockAndWall());
    const result = await run(context(), call('move_token', freely({ near: T2 })));
    expect(result).toMatchObject({ ok: false, code: 'free_needs_cell' });
    expect(bodies.move).toStrictEqual([]);
  });

  test('is a walk when free is false', async () => {
    const { run, bodies } = setup();
    await run(context(), call('move_token', { tokenId: T1, x: 3, y: 1, free: false }));
    expect(bodies.move[0]).not.toHaveProperty('free');
  });

  test('still answers token_not_found and board_not_found', async () => {
    const { run } = setup({}, rockAndWall());
    expect(
      await run(context(), call('move_token', { tokenId: 'nope', free: true, x: 1, y: 2 })),
    ).toMatchObject({ ok: false, code: 'token_not_found' });
    expect(
      await run(context({ boardId: 'nope' }), call('move_token', freely({ x: 6, y: 1 }))),
    ).toMatchObject({ ok: false, code: 'board_not_found' });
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

  test('picks the same cell on the same input', async () => {
    const first = setup();
    const second = setup();
    await first.run(context(), near(T2, FOE));
    await second.run(context(), near(T2, FOE));
    const at = (world: typeof first) =>
      world.boards.board.tokens.find((token) => token.id === T2) as { x: number; y: number };
    expect(at(first)).toMatchObject({ x: 5, y: 5 });
    expect(at(second)).toStrictEqual(at(first));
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
    });
    expect(bodies.move).toStrictEqual([]);
  });

  test('still lets the rules refuse a target that is too far to reach this turn', async () => {
    const { run, boards } = setup({
      tokens: [
        boardToken({ id: T1, x: 0, y: 0, speedFeet: 10 }),
        boardToken({ id: FOE, side: 'foe', ownerId: null, x: 6, y: 6 }),
      ],
    });
    expect(await run(context(), near(T1, FOE))).toMatchObject({
      ok: false,
      code: 'move_refused',
      data: { reason: 'too_far' },
    });
    expect(boards.moves).toStrictEqual([]);
  });
});

describe('go_to_place', () => {
  const PLACE = 'f0000000-0000-4000-8000-000000000001';
  const go = () => call('go_to_place', { placeId: PLACE });

  test('takes the party to the place from the board of the turn, as the game master', async () => {
    const { run, bodies, stub } = setup();
    stub.travel = { ok: true, boardId: 'b-new', created: true, moved: 3 };
    expect(await run(context(), go())).toStrictEqual({
      id: 'call-1',
      name: 'go_to_place',
      ok: true,
      data: { boardId: 'b-new', created: true, moved: 3 },
    });
    expect(bodies.travel).toStrictEqual([[GM, BOARD_CAMPAIGN, board().id, PLACE]]);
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

  test('refuses by the code of the reason, with no data, so the model narrates without changing', async () => {
    const { run, stub } = setup();
    stub.travel = { ok: false, error: 'place_has_no_map' };
    expect(await run(context(), go())).toStrictEqual({
      id: 'call-1',
      name: 'go_to_place',
      ok: false,
      code: 'place_has_no_map',
      data: {},
    });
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

  test('asks under the key of its call, so that a step tried again does not roll twice', async () => {
    const { run, bodies } = setup();
    await run({ ...context(), callKey: 'step:1:0' }, call('request_roll', args));
    await run({ ...context(), callKey: 'step:1:0' }, call('request_roll', args));
    await run({ ...context(), callKey: 'step:1:1' }, call('request_roll', args));
    const keys = bodies.roll.map((body) => (body as { requestKey: string }).requestKey);
    expect(keys[0]).toBe(await uuidFromKey(webCryptoSha256, 'step:1:0', 0));
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).toBe(await uuidFromKey(webCryptoSha256, 'step:1:1', 0));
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

  test('passes on the errors of the use case by their code', async () => {
    const { run, stub } = setup();
    stub.roll = { ok: false, error: 'rate_limited' };
    const result = await run(context(), call('request_roll', args));
    expect(result).toStrictEqual({
      id: 'call-1',
      name: 'request_roll',
      ok: false,
      code: 'rate_limited',
      data: {},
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

  test('refuses a token that is not on the board', async () => {
    const { run, bodies } = setup();
    const result = await run(
      context(),
      call('reveal', { tokenId: 'a0000000-0000-4000-8000-0000000000ff' }),
    );
    expect(result).toMatchObject({ ok: false, code: 'token_not_found' });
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

  test('says why the use case refused', async () => {
    const { run, stub } = setup();
    stub.patch = { ok: false, error: 'stale_version' };
    expect(await run(context(), call('reveal', { tokenId: HIDDEN_FOE }))).toStrictEqual({
      id: 'call-1',
      name: 'reveal',
      ok: false,
      code: 'stale_version',
      data: {},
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

  test('says when something interrupts the rest, and sends nothing else of the call', async () => {
    const { run, rested } = setup();
    await run(context(), rest({ kind: 'long', day: 4, interrupted: true }));
    await run(context(), rest({ kind: 'long', day: 4, interrupted: false }));
    expect(rested.map(({ body }) => body)).toStrictEqual([
      { campaignId: BOARD_CAMPAIGN, requestKey: KEY, day: 4, kind: 'long', interrupted: true },
      { campaignId: BOARD_CAMPAIGN, requestKey: KEY, day: 4, kind: 'long', interrupted: false },
    ]);
  });

  test('says how many days a journey takes', async () => {
    const { run, rested } = setup();
    await run(context(), rest({ kind: 'sleepless', day: 4, days: 3 }));
    expect(rested.map(({ body }) => body)).toStrictEqual([
      { campaignId: BOARD_CAMPAIGN, requestKey: KEY, day: 4, kind: 'sleepless', days: 3 },
    ]);
  });

  test('names the rest by the key of its call, so a step that is tried again asks for the same one', async () => {
    const { run, rested } = setup();
    await run({ ...context(), callKey: 'step:1:0' }, rest());
    await run({ ...context(), callKey: 'step:1:0' }, rest());
    await run({ ...context(), callKey: 'step:1:1' }, rest());
    const keys = rested.map(({ body }) => (body as { requestKey: string }).requestKey);
    expect(keys[0]).toBe(await uuidFromKey(webCryptoSha256, 'step:1:0', 0));
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).toBe(await uuidFromKey(webCryptoSha256, 'step:1:1', 0));
    expect(keys[2]).not.toBe(keys[0]);
  });

  test.each([
    'combat_running',
    'someone_is_dying',
    'nobody_to_rest',
    'day_moved',
    'forbidden',
  ] as const)('tells the model why the server refused: %s', async (error) => {
    const { run, stub } = setup();
    stub.rest = { ok: false, error };
    expect(await run(context(), rest())).toStrictEqual({
      id: 'call-1',
      name: 'rest',
      ok: false,
      code: error,
      data: {},
    });
  });
});

describe('the tools without a use case yet', () => {
  test.each(['roll_passive', 'update_sheet', 'spawn_token', 'remove_token', 'grant_xp'])(
    '%s answers not_available_yet and touches nothing',
    async (name) => {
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
    },
  );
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

  test('answers a search that failed as one with nothing to find, the total and no more', async () => {
    const { run } = setup();
    const result = await run(context(), call('search', { tokenId: T1 }));
    expect(result.ok && result.data).toStrictEqual({ total: 12, found: false });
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

  test('is refused for a board that is not there', async () => {
    const { run } = setup();
    expect(
      await run(
        context({ boardId: 'b0000000-0000-4000-8000-0000000000ff' }),
        call('search', { tokenId: T1 }),
      ),
    ).toMatchObject({ ok: false, code: 'board_not_found' });
  });
});

test('gives an item under an id that is the same when the step is tried again', async () => {
  const { run, gifts } = setup();
  const asked = call('give_homebrew', { characterId: 'c', name: 'Botas' });
  expect(await run(context({ callKey: 'step' }), asked)).toMatchObject({ ok: true });
  await run(context({ callKey: 'step' }), asked);
  await run(context(), asked);
  const again = await uuidFromKey(webCryptoSha256, 'step', 0);
  expect(gifts).toStrictEqual([
    [context({ callKey: 'step' }), asked, again],
    [context({ callKey: 'step' }), asked, again],
    [context(), asked, KEY],
  ]);
});

test('gives and takes things and coins under a key that is the same when the step is tried again', async () => {
  const { run, awards } = setup();
  const calls = ['give_item', 'take_item', 'change_coins', 'cast_spell'].map((name) =>
    call(name, { characterId: 'c' }),
  );
  for (const asked of calls) {
    expect(await run(context({ callKey: 'step' }), asked)).toMatchObject({ ok: true });
  }
  const key = await uuidFromKey(webCryptoSha256, 'step', 0);
  expect(awards).toStrictEqual(calls.map((asked) => [context({ callKey: 'step' }), asked, key]));
});
