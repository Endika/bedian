import { describe, expect, test } from 'vitest';
import { GM_COMBAT_TOOLS, GM_TOOLS } from '../../../src/application/ai/gmTools';
import { spokeEvents, validateNarration } from '../../../src/application/ai/narration';
import { validateToolCall } from '../../../src/application/ai/validateToolCall';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { PRICES } from '../../../src/domain/ai/CostLedger';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import { createScriptedGameMaster } from '../../../src/infrastructure/ai/scriptedGameMaster';
import type { BudgetLimits } from '../../../src/server/ai/budget';
import type {
  ContextBlock,
  GameMasterAnswer,
  GmScene,
  RawToolCall,
  TurnLimits,
} from '../../../src/server/ai/gmPorts';
import {
  createGmTurnHandler,
  DEFAULT_TURN_LIMITS,
  GM_CALL_TIMEOUT_MS,
  GM_MAX_OUTPUT_TOKENS,
  type GmTurnHandlerDeps,
  type GmTurnReply,
  playGmTurn,
  proposeGmTurn,
} from '../../../src/server/ai/gmTurnHandler';
import type { NewAiCall, SpendReserver } from '../../../src/server/ai/ports';
import { createMoveHandler } from '../../../src/server/board/moveHandler';
import { createPatchHandler } from '../../../src/server/board/patchHandler';
import { uuidFromKey } from '../../../src/server/combat/uuidFromKey';
import { createRollHandler } from '../../../src/server/dice/rollHandler';
import { createFakeAiCombat } from '../../fakes/fakeAiCombat';
import { createFakeProposalStore } from '../../fakes/fakeProposalStore';
import { createFakeRollStore } from '../../fakes/fakeRollStore';
import { createFakeSearch } from '../../fakes/fakeSearch';
import { createFakeSpendReserver } from '../../fakes/fakeSpendReserver';
import { noTravel } from '../../fakes/fakeTravel';
import { noGift } from '../../fakes/noGift';
import { noRest } from '../../fakes/noRest';
import { noRollEvents } from '../../fakes/rollEvents';
import { sequenceRng } from '../../fakes/sequenceRng';
import { board, boardToken, HIDDEN_FOE, T1, T2, table } from '../board/boardFixtures';

const CAMPAIGN = board().campaignId;
const BOARD = board().id;
const GM = 'gm';
const HAIKU = 'eu.anthropic.claude-haiku-4-5-20251001-v1:0';
const USAGE = {
  inputTokens: 1000,
  outputTokens: 100,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  model: HAIKU,
};
const HAIKU_COST = 1650;

type Step =
  | {
      narration?: unknown;
      toolCalls?: RawToolCall[];
      usage?: typeof USAGE;
      advanceMs?: number;
    }
  | { error: 'unavailable' | 'out_of_budget' | 'invalid_reply' | 'timeout'; advanceMs?: number };

type Options = {
  steps?: readonly Step[] | ((index: number) => Step);
  limits?: Partial<TurnLimits>;
  budget?: BudgetLimits;
  scene?: GmScene | null;
  boardOverrides?: Parameters<typeof table>[0];
  insert?: 'ok' | 'fail';
  spentToday?: number;
  gmEverywhere?: boolean;
};

const move = (id: string, tokenId: string, x: number, y: number): RawToolCall => ({
  id,
  name: 'move_token',
  arguments: { tokenId, x, y },
});

const rollCall = (id: string): RawToolCall => ({
  id,
  name: 'request_roll',
  arguments: { characterId: 'ch1', dice: '1d20+5>=15', reason: 'Stealth check' },
});

const say = (text: string) => [{ kind: 'narration', text }];

function setup(options: Options = {}) {
  const boards = table(options.boardOverrides);
  const rolls = createFakeRollStore();
  const proposals = createFakeProposalStore();
  rolls.addMember(CAMPAIGN, GM, 'gm');
  let time = Date.parse('2026-12-14T10:00:00.000Z');
  const clock = { now: () => new Date(time) };
  const requests: {
    role: string;
    context: readonly ContextBlock[];
    tools: readonly unknown[];
  }[] = [];
  const inserted: NewAiCall[] = [];
  const queries: { userId: string | null }[] = [];
  const logs: string[] = [];
  const loads: unknown[] = [];
  const rested: unknown[] = [];
  const steps = options.steps ?? [];
  const stepAt = (index: number): Step =>
    typeof steps === 'function' ? steps(index) : (steps[index] ?? { narration: say('The end.') });

  const base = createFakeSpendReserver({
    dailySpent: options.spentToday ?? 0,
    monthlySpent: options.spentToday ?? 0,
    settleFails: options.insert === 'fail',
  });
  const reserver: SpendReserver = {
    async reserve(request) {
      queries.push({ userId: request.userId });
      return base.reserve(request);
    },
    async settle(id, call) {
      inserted.push(call);
      return base.settle(id, call);
    },
  };
  const scene: GmScene | null =
    options.scene === undefined
      ? {
          blocks: [
            { kind: 'rules', content: 'R', cacheable: true },
            { kind: 'scene', content: 'S', cacheable: false },
          ],
          speakerIds: ['npc-1'],
          gmMode: 'ia',
        }
      : options.scene;
  const combat = createFakeAiCombat();
  const deps: GmTurnHandlerDeps<(typeof GM_TOOLS)[number]> = {
    gm: {
      async takeTurn(request): Promise<GameMasterAnswer> {
        requests.push(request);
        const step = stepAt(requests.length - 1);
        time += step.advanceMs ?? 0;
        if ('error' in step) return { ok: false, error: step.error };
        return {
          ok: true,
          turn: {
            narration: step.narration ?? [],
            toolCalls: step.toolCalls ?? [],
            usage: step.usage ?? USAGE,
          },
        };
      },
    },
    tools: GM_TOOLS,
    validateNarration,
    spokeEvents,
    validateToolCall,
    scenes: {
      async load(request) {
        loads.push(request);
        return scene;
      },
    },
    boards,
    proposals,
    roles: options.gmEverywhere ? { roleOf: async () => 'gm' as const } : boards,
    reserver,
    clock,
    budget: options.budget ?? {
      dailyPerPersonMicrousd: 1_000_000,
      monthlyTotalMicrousd: 5_000_000,
    },
    limits: { ...DEFAULT_TURN_LIMITS, estimateMicrousd: 100, ...options.limits },
    log: (code) => logs.push(code),
    search: createFakeSearch(),
    move: createMoveHandler({
      store: boards,
      roles: boards,
      movementFor: () => srdMovement,
      visionFor: () => srdVision,
    }),
    patch: createPatchHandler({ store: boards, roles: boards, visionFor: () => srdVision }),
    roll: createRollHandler({
      store: rolls,
      membership: rolls,
      settings: rolls,
      events: noRollEvents,
      rng: sequenceRng([14, 123456, 14, 123456, 14, 123456, 14, 123456]),
      sha256: webCryptoSha256,
      newId: () => 'e0000000-0000-4000-8000-000000000002',
    }),
    travel: noTravel,
    giveHomebrew: noGift,
    award: noGift,
    rest: async (_userId, body) => {
      rested.push(body);
      return { ok: true, day: 4 };
    },
    combat,
    sha256: webCryptoSha256,
    combatTools: GM_COMBAT_TOOLS,
    movementFor: () => srdMovement,
    newId: (() => {
      let n = 0;
      return () => `e0000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
    })(),
  };
  const handler = createGmTurnHandler(deps);
  return {
    deps,
    combat,
    sha256: webCryptoSha256,
    handler,
    boards,
    rolls,
    proposals,
    requests,
    inserted,
    queries,
    logs,
    loads,
    rested,
  };
}

const body = (extra: object = {}) => ({ campaignId: CAMPAIGN, boardId: BOARD, ...extra });
const ok = (reply: GmTurnReply) => {
  if (!reply.ok) throw new Error(`expected an answer, got ${reply.error}`);
  if ('proposed' in reply) throw new Error('expected a turn played in the open, got a proposal');
  return reply;
};

describe('a turn with the scripted game master', () => {
  test('moves a token, asks for a roll and narrates, through the use cases', async () => {
    const boards = table();
    const rolls = createFakeRollStore();
    rolls.addMember(CAMPAIGN, GM, 'gm');
    const inserted: NewAiCall[] = [];
    const gm = createScriptedGameMaster([
      {
        narration: [{ kind: 'speech', speakerId: 'npc-1', text: 'Halt!' }],
        toolCalls: [move('m1', T1, 3, 1), rollCall('r1')],
      },
      { narration: say('Aldara slips past the guard.') },
    ]);
    const handler = createGmTurnHandler({
      gm,
      tools: GM_TOOLS,
      validateNarration,
      spokeEvents,
      validateToolCall,
      scenes: { load: async () => ({ blocks: [], speakerIds: ['npc-1'], gmMode: 'ia' as const }) },
      boards,
      roles: boards,
      proposals: createFakeProposalStore(),
      reserver: {
        reserve: async () => ({ ok: true, id: 'reservation' }),
        settle: async (_id, call) => {
          inserted.push(call);
          return { ok: true };
        },
      },
      clock: { now: () => new Date('2026-12-14T10:00:00Z') },
      budget: { dailyPerPersonMicrousd: 1_000_000, monthlyTotalMicrousd: 5_000_000 },
      limits: DEFAULT_TURN_LIMITS,
      prices: {
        ...PRICES,
        models: {
          ...PRICES.models,
          scripted: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        },
      },
      log: () => {
        throw new Error('nothing should be logged');
      },
      search: createFakeSearch(),
      move: createMoveHandler({
        store: boards,
        roles: boards,
        movementFor: () => srdMovement,
        visionFor: () => srdVision,
      }),
      patch: createPatchHandler({ store: boards, roles: boards, visionFor: () => srdVision }),
      roll: createRollHandler({
        store: rolls,
        membership: rolls,
        settings: rolls,
        events: noRollEvents,
        rng: sequenceRng([14, 123456]),
        sha256: webCryptoSha256,
        newId: () => 'e0000000-0000-4000-8000-000000000002',
      }),
      travel: noTravel,
      rest: noRest,
      giveHomebrew: noGift,
      award: noGift,
      combat: createFakeAiCombat(),
      sha256: webCryptoSha256,
      combatTools: GM_COMBAT_TOOLS,
      movementFor: () => srdMovement,
      newId: () => 'e0000000-0000-4000-8000-000000000001',
    });

    const reply = await handler(GM, body({ input: 'The party enters.' }));

    expect(reply).toStrictEqual({
      ok: true,
      actor: 'ia',
      steps: 2,
      stop: 'done',
      blocks: [
        { kind: 'speech', speakerId: 'npc-1', text: 'Halt!' },
        { kind: 'narration', text: 'Aldara slips past the guard.' },
      ],
      spoke: [{ type: 'Spoke', speakerId: 'npc-1', text: 'Halt!' }],
      tools: [
        { id: 'm1', name: 'move_token', ok: true, data: { version: 8, cost: 10 } },
        {
          id: 'r1',
          name: 'request_roll',
          ok: true,
          data: {
            rollId: '00000000-0000-4000-8000-000000000001',
            visibility: 'public',
            total: 19,
            success: true,
          },
        },
      ],
    });
    expect(boards.board.tokens.find((token) => token.id === T1)).toMatchObject({ x: 3, y: 1 });
    expect(rolls.rows).toHaveLength(1);
    expect(inserted).toHaveLength(2);
    expect(gm.requests).toHaveLength(2);
  });
});

describe('what the model is given', () => {
  test('the scene and the catalogue in the first step, and what the scene was asked with', async () => {
    const { handler, requests, loads } = setup();
    await handler(GM, body({ input: 'We go in.' }));
    expect(loads).toStrictEqual([
      { campaignId: CAMPAIGN, boardId: BOARD, userId: GM, input: 'We go in.' },
    ]);
    expect(requests).toHaveLength(1);
    expect(requests[0]?.context).toStrictEqual([
      { kind: 'rules', content: 'R', cacheable: true },
      { kind: 'scene', content: 'S', cacheable: false },
    ]);
    expect(requests[0]?.tools).toBe(GM_TOOLS);
  });

  test('is the game master to the model, which reads its text strictly', async () => {
    const { handler, requests } = setup();
    await handler(GM, body());
    expect(requests[0]?.role).toBe('gm');
  });

  test('a null input is asked for as null', async () => {
    const { handler, loads } = setup();
    await handler(GM, body());
    expect(loads).toStrictEqual([
      { campaignId: CAMPAIGN, boardId: BOARD, userId: GM, input: null },
    ]);
  });

  test('every step after the first reads what happened to the calls so far, never cached', async () => {
    const { handler, requests } = setup({
      boardOverrides: { tokens: [boardToken({ id: T1, x: 1, y: 1, speedFeet: 10 })] },
      steps: [
        { toolCalls: [move('a', T1, 5, 1), { id: 'b', name: 'dance', arguments: {} }] },
        { narration: 'oops', toolCalls: [move('c', T1, 2, 1), rollCall('d')] },
        { narration: say('Done.') },
      ],
    });
    await handler(GM, body());
    const header =
      'What happened to your calls so far in this turn. Fix every error and go on, or answer without tool calls when the scene is done.';
    const first = [
      'Step 1:',
      '- a move_token: error move_refused {"reason":"too_far","step":2}',
      '- b unknown tool: error invalid_call {} (unknown tool "dance")',
    ];
    expect(requests[1]?.context.slice(2)).toStrictEqual([
      { kind: 'turns', content: [header, ...first].join('\n'), cacheable: false },
    ]);
    expect(requests[2]?.context.slice(2)).toStrictEqual([
      {
        kind: 'turns',
        content: [
          header,
          ...first,
          'Step 2:',
          '- narration refused: narration must be a list of blocks',
          '- c move_token: ok {"version":8,"cost":5}',
          '- d request_roll: ok {"rollId":"00000000-0000-4000-8000-000000000001","visibility":"public","total":19,"success":true}',
        ].join('\n'),
        cacheable: false,
      },
    ]);
    expect(requests[2]?.context).toHaveLength(3);
  });

  test('a failed call is described to the model with its detail and the client without it', async () => {
    const { handler, requests } = setup({
      steps: [
        {
          toolCalls: [
            {
              id: 'x',
              name: 'request_roll',
              arguments: { characterId: 'c', dice: '1d20', reason: 'r'.repeat(81) },
            },
          ],
        },
      ],
    });
    const reply = ok(await handler(GM, body()));
    expect(reply.tools).toStrictEqual([
      { id: 'x', name: 'request_roll', ok: false, code: 'reason_too_long', data: {} },
    ]);
    expect(requests[1]?.context.at(-1)?.content).toContain(
      '- x request_roll: error reason_too_long {} (reason must be at most 80 characters)',
    );
  });
});

describe('a wrong move comes back and is corrected in the next step', () => {
  test('the error goes to the model, the corrected move is run, and both are reported', async () => {
    const { handler, requests, boards } = setup({
      boardOverrides: { tokens: [boardToken({ id: T1, x: 1, y: 1, speedFeet: 10 })] },
      steps: [
        { toolCalls: [move('bad', T1, 5, 1)] },
        { toolCalls: [move('good', T1, 2, 1)] },
        { narration: say('Aldara steps forward.') },
      ],
    });
    const reply = ok(await handler(GM, body()));
    expect(reply.steps).toBe(3);
    expect(reply.stop).toBe('done');
    expect(reply.tools).toStrictEqual([
      {
        id: 'bad',
        name: 'move_token',
        ok: false,
        code: 'move_refused',
        data: { reason: 'too_far', step: 2 },
      },
      { id: 'good', name: 'move_token', ok: true, data: { version: 8, cost: 5 } },
    ]);
    expect(boards.moves).toHaveLength(1);
    expect(requests[1]?.context.at(-1)?.content).toContain('error move_refused');
  });

  test('an unknown tool is an error for the model and reaches the client as a code only', async () => {
    const { handler } = setup({
      steps: [{ toolCalls: [{ id: 'z', name: 'fly', arguments: {} }] }],
    });
    const reply = ok(await handler(GM, body()));
    expect(reply.tools).toStrictEqual([
      { id: 'z', name: null, ok: false, code: 'invalid_call', data: {} },
    ]);
    expect(JSON.stringify(reply)).not.toContain('fly');
  });

  test('calls run in order, each on the board as the one before left it', async () => {
    const { handler, boards } = setup({
      steps: [{ toolCalls: [move('a', T1, 2, 1), move('b', T2, 5, 6)] }],
    });
    const reply = ok(await handler(GM, body()));
    expect(reply.tools.map((tool) => tool.ok && tool.data)).toStrictEqual([
      { version: 8, cost: 5 },
      { version: 9, cost: 5 },
    ]);
    expect(boards.moves.map((m) => m.tokenId)).toStrictEqual([T1, T2]);
  });

  test('narration that does not fit is dropped and asked again', async () => {
    const { handler, requests } = setup({
      steps: [
        { narration: [{ kind: 'speech', speakerId: 'nobody', text: 'Hi' }] },
        { narration: say('Better.') },
      ],
    });
    const reply = ok(await handler(GM, body()));
    expect(reply.blocks).toStrictEqual([{ kind: 'narration', text: 'Better.' }]);
    expect(reply.steps).toBe(2);
    expect(requests[1]?.context.at(-1)?.content).toContain(
      '- narration refused: block 0: speaker is not in the scene',
    );
  });

  test('a step with calls is followed by another so that the model can narrate what happened', async () => {
    const { handler, requests } = setup({
      steps: [{ narration: say('He walks.'), toolCalls: [move('a', T1, 2, 1)] }, { narration: [] }],
    });
    const reply = ok(await handler(GM, body()));
    expect(requests).toHaveLength(2);
    expect(reply.blocks).toStrictEqual([{ kind: 'narration', text: 'He walks.' }]);
  });

  test('an answer with no narration and no calls is a finished turn', async () => {
    const { handler, requests } = setup({ steps: [{ narration: [] }] });
    const reply = ok(await handler(GM, body()));
    expect(requests).toHaveLength(1);
    expect(reply).toMatchObject({ steps: 1, stop: 'done', blocks: [], tools: [] });
  });
});

describe('the calls of one answer', () => {
  test('are all run when there are exactly as many as the limit allows', async () => {
    const { handler } = setup({
      limits: { maxCallsPerStep: 2 },
      steps: [{ toolCalls: [move('a', T1, 2, 1), move('b', T1, 3, 1)] }],
    });
    const reply = ok(await handler(GM, body()));
    expect(reply.tools.map((tool) => tool.ok)).toStrictEqual([true, true]);
  });

  test('beyond the limit are refused and not run', async () => {
    const { handler, boards, requests } = setup({
      limits: { maxCallsPerStep: 2 },
      steps: [{ toolCalls: [move('a', T1, 2, 1), move('b', T1, 3, 1), move('c', T1, 4, 1)] }],
    });
    const reply = ok(await handler(GM, body()));
    expect(reply.tools[2]).toStrictEqual({
      id: 'c',
      name: null,
      ok: false,
      code: 'too_many_calls',
      data: {},
    });
    expect(boards.moves).toHaveLength(2);
    expect(requests[1]?.context.at(-1)?.content).toContain(
      '- c unknown tool: error too_many_calls {} (at most 2 tool calls per answer)',
    );
  });
});

describe('the number of steps', () => {
  const always = (): Step => ({ toolCalls: [rollCall('r')] });

  test('stops after exactly the maximum when the model keeps calling tools', async () => {
    const { handler, requests, inserted } = setup({ limits: { maxSteps: 3 }, steps: always });
    const reply = ok(await handler(GM, body()));
    expect(reply.steps).toBe(3);
    expect(reply.stop).toBe('max_steps');
    expect(requests).toHaveLength(3);
    expect(inserted).toHaveLength(3);
  });

  test('a maximum of one step runs one call', async () => {
    const { handler, requests } = setup({ limits: { maxSteps: 1 }, steps: always });
    const reply = ok(await handler(GM, body()));
    expect(reply).toMatchObject({ steps: 1, stop: 'max_steps' });
    expect(requests).toHaveLength(1);
  });

  test('finishing on the last step is done, not max_steps', async () => {
    const { handler } = setup({
      limits: { maxSteps: 2 },
      steps: [always(), { narration: say('Done.') }],
    });
    expect(ok(await handler(GM, body()))).toMatchObject({ steps: 2, stop: 'done' });
  });

  test('by default there are four, eight calls an answer, a minute and a twentieth of a dollar', () => {
    expect(DEFAULT_TURN_LIMITS).toStrictEqual({
      maxSteps: 4,
      maxCallsPerStep: 8,
      timeBudgetMs: 60_000,
      estimateMicrousd: 50_000,
    });
  });
});

describe('the time budget', () => {
  test('no new step starts once the budget is spent, to the millisecond', async () => {
    const { handler, requests } = setup({
      limits: { maxSteps: 10, timeBudgetMs: 1000 },
      steps: () => ({ toolCalls: [rollCall('r')], advanceMs: 500 }),
    });
    const reply = ok(await handler(GM, body()));
    expect(reply).toMatchObject({ steps: 2, stop: 'time_budget' });
    expect(requests).toHaveLength(2);
  });

  test('a step still starts one millisecond before the budget is spent', async () => {
    const { handler, requests } = setup({
      limits: { maxSteps: 4, timeBudgetMs: 1000 },
      steps: [
        { toolCalls: [rollCall('r')], advanceMs: 333 },
        { toolCalls: [rollCall('r')], advanceMs: 333 },
        { toolCalls: [rollCall('r')], advanceMs: 333 },
        { narration: say('End.') },
      ],
    });
    const reply = ok(await handler(GM, body()));
    expect(reply).toMatchObject({ steps: 4, stop: 'done' });
    expect(requests).toHaveLength(4);
  });

  test('the first step always starts, whatever the budget', async () => {
    const { handler } = setup({ limits: { timeBudgetMs: 0 }, steps: [{ narration: say('Hi') }] });
    expect(ok(await handler(GM, body()))).toMatchObject({ steps: 1, stop: 'done' });
  });
});

describe('the spend', () => {
  test('is checked before the model is called, and out_of_budget calls no one', async () => {
    const { handler, requests, inserted, queries } = setup({
      budget: { dailyPerPersonMicrousd: 1000, monthlyTotalMicrousd: 5000 },
      spentToday: 901,
      limits: { estimateMicrousd: 100 },
    });
    expect(await handler(GM, body())).toStrictEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'daily',
    });
    expect(requests).toHaveLength(0);
    expect(inserted).toHaveLength(0);
    expect(queries[0]).toStrictEqual({ userId: GM });
  });

  test('being exactly at the cap with the estimate is allowed', async () => {
    const { handler, requests } = setup({
      budget: { dailyPerPersonMicrousd: 1000, monthlyTotalMicrousd: 5000 },
      spentToday: 900,
      limits: { estimateMicrousd: 100 },
    });
    expect(ok(await handler(GM, body())).stop).toBe('done');
    expect(requests).toHaveLength(1);
  });

  test('a monthly cap says so', async () => {
    const { handler } = setup({
      budget: { dailyPerPersonMicrousd: 5000, monthlyTotalMicrousd: 1000 },
      spentToday: 901,
      limits: { estimateMicrousd: 100 },
    });
    expect(await handler(GM, body())).toStrictEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'monthly',
    });
  });

  test('a reservation that cannot be made is unavailable and calls no one', async () => {
    const boards = table();
    const calls: string[] = [];
    const handler = createGmTurnHandler({
      gm: {
        async takeTurn() {
          calls.push('model');
          return { ok: false, error: 'unavailable' };
        },
      },
      tools: GM_TOOLS,
      validateNarration,
      spokeEvents,
      validateToolCall,
      scenes: { load: async () => ({ blocks: [], speakerIds: [], gmMode: 'ia' as const }) },
      boards,
      roles: boards,
      proposals: createFakeProposalStore(),
      reserver: {
        reserve: async () => ({ ok: false, error: 'unavailable' }),
        settle: async () => ({ ok: true }),
      },
      clock: { now: () => new Date() },
      budget: { dailyPerPersonMicrousd: 1, monthlyTotalMicrousd: 1 },
      limits: DEFAULT_TURN_LIMITS,
      log: () => {},
      search: createFakeSearch(),
      move: async () => ({ ok: false, error: 'unavailable' }),
      patch: async () => ({ ok: false, error: 'unavailable' }),
      roll: async () => ({ ok: false, error: 'unavailable' }),
      travel: noTravel,
      rest: noRest,
      giveHomebrew: noGift,
      award: noGift,
      combat: createFakeAiCombat(),
      sha256: webCryptoSha256,
      combatTools: GM_COMBAT_TOOLS,
      movementFor: () => srdMovement,
      newId: () => 'x',
    });
    expect(await handler(GM, body())).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(calls).toStrictEqual([]);
  });

  test('every call is recorded with its tokens, its model, its cost, its duration and no text', async () => {
    const { handler, inserted } = setup({
      steps: [
        { toolCalls: [rollCall('r')], advanceMs: 250 },
        {
          narration: say('Secret text'),
          advanceMs: 40,
          usage: { ...USAGE, inputTokens: 2000, cacheReadTokens: 500, cacheWriteTokens: 10 },
        },
      ],
    });
    await handler(GM, body());
    expect(inserted).toStrictEqual([
      {
        userId: GM,
        campaignId: CAMPAIGN,
        role: 'gm',
        model: HAIKU,
        inputTokens: 1000,
        outputTokens: 100,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        costMicrousd: HAIKU_COST,
        durationMs: 250,
      },
      {
        userId: GM,
        campaignId: CAMPAIGN,
        role: 'gm',
        model: HAIKU,
        inputTokens: 2000,
        outputTokens: 100,
        cacheReadTokens: 500,
        cacheWriteTokens: 10,
        costMicrousd: 2200 + 550 + 55 + 14,
        durationMs: 40,
      },
    ]);
    expect(JSON.stringify(inserted)).not.toContain('Secret text');
  });

  test('what the first calls cost counts against the cap of the next step, to the micro-dollar', async () => {
    const run = (daily: number) =>
      setup({
        budget: { dailyPerPersonMicrousd: daily, monthlyTotalMicrousd: 5_000_000 },
        limits: { estimateMicrousd: 100 },
        steps: () => ({ toolCalls: [rollCall('r')] }),
      });
    const exact = run(HAIKU_COST + 100);
    expect(ok(await exact.handler(GM, body())).steps).toBe(2);
    const over = run(HAIKU_COST + 99);
    expect(ok(await over.handler(GM, body()))).toMatchObject({ steps: 1, stop: 'out_of_budget' });
  });

  test('a settlement that cannot be written is logged by a fixed code and the turn goes on', async () => {
    const { handler, logs } = setup({ insert: 'fail', steps: [{ narration: say('Hi') }] });
    const reply = ok(await handler(GM, body()));
    expect(reply.blocks).toHaveLength(1);
    expect(logs).toStrictEqual(['ledger_unavailable']);
  });

  test('a model without a price is logged as such', async () => {
    const { handler, logs } = setup({
      steps: [{ narration: say('Hi'), usage: { ...USAGE, model: 'mystery' } }],
    });
    ok(await handler(GM, body()));
    expect(logs).toStrictEqual(['ledger_unknown_model']);
  });

  test('prices are the committed ones unless the caller gives others', async () => {
    const { handler, inserted } = setup({ steps: [{ narration: say('Hi') }] });
    await handler(GM, body());
    expect(inserted[0]?.costMicrousd).toBe(HAIKU_COST);
  });
});

describe('when the model cannot answer', () => {
  test.each(['unavailable', 'out_of_budget', 'invalid_reply', 'timeout'] as const)(
    'in the first step %s is the error of the turn and nothing is recorded',
    async (error) => {
      const { handler, inserted } = setup({ steps: [{ error }] });
      expect(await handler(GM, body())).toStrictEqual({ ok: false, error });
      expect(inserted).toHaveLength(0);
    },
  );

  test.each(['unavailable', 'out_of_budget', 'invalid_reply', 'timeout'] as const)(
    'in a later step %s ends the turn with what was already done',
    async (error) => {
      const { handler, boards } = setup({
        steps: [{ toolCalls: [move('a', T1, 2, 1)], narration: say('He goes.') }, { error }],
      });
      const reply = ok(await handler(GM, body()));
      expect(reply).toMatchObject({ steps: 1, stop: error });
      expect(reply.blocks).toStrictEqual([{ kind: 'narration', text: 'He goes.' }]);
      expect(reply.tools).toHaveLength(1);
      expect(boards.moves).toHaveLength(1);
    },
  );
});

describe('who may ask for a turn', () => {
  test('a player and a stranger get not_found, and nothing runs', async () => {
    const { handler, boards, requests, queries, loads } = setup();
    boards.setRole('player-1', 'player');
    for (const userId of ['player-1', 'stranger']) {
      expect(await handler(userId, body())).toStrictEqual({ ok: false, error: 'not_found' });
    }
    expect(requests).toHaveLength(0);
    expect(queries).toHaveLength(0);
    expect(loads).toHaveLength(0);
  });

  test('a board of another campaign or one that does not exist is not_found', async () => {
    const { handler, requests } = setup();
    expect(
      await handler(GM, body({ boardId: 'b0000000-0000-4000-8000-0000000000ff' })),
    ).toStrictEqual({ ok: false, error: 'not_found' });
    const other = setup({ boardOverrides: { campaignId: 'c0000000-0000-4000-8000-0000000000ff' } });
    other.boards.setRole(GM, 'gm');
    expect(await other.handler(GM, body())).toStrictEqual({ ok: false, error: 'not_found' });
    expect(requests).toHaveLength(0);
    expect(other.requests).toHaveLength(0);
  });

  test('the game master of one campaign gets not_found for a board of another', async () => {
    const { handler, requests } = setup({
      gmEverywhere: true,
      boardOverrides: { campaignId: 'c0000000-0000-4000-8000-0000000000ff' },
    });
    expect(await handler(GM, body())).toStrictEqual({ ok: false, error: 'not_found' });
    expect(requests).toHaveLength(0);
  });

  test('a campaign without a scene to play is not_found', async () => {
    const { handler, requests } = setup({ scene: null });
    expect(await handler(GM, body())).toStrictEqual({ ok: false, error: 'not_found' });
    expect(requests).toHaveLength(0);
  });

  test('a table run by a person is human_gm before any model call, charge or ledger write', async () => {
    const { handler, requests, queries, inserted, logs } = setup({
      scene: { blocks: [], speakerIds: [], gmMode: 'humano' },
    });
    expect(await handler(GM, body())).toStrictEqual({ ok: false, error: 'human_gm' });
    expect(requests).toHaveLength(0);
    expect(queries).toHaveLength(0);
    expect(inserted).toHaveLength(0);
    expect(logs).toHaveLength(0);
  });

  test('a table run by the AI plays the turn in the open', async () => {
    const { handler, requests, proposals } = setup({
      scene: { blocks: [], speakerIds: [], gmMode: 'ia' },
    });
    ok(await handler(GM, body()));
    expect(requests).toHaveLength(1);
    expect(proposals.kept).toHaveLength(0);
  });

  test('a body that is not a turn is invalid_request before anything is read', async () => {
    const { handler, queries } = setup();
    expect(await handler(GM, { campaignId: 'x' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(queries).toHaveLength(0);
  });
});

describe('the limits of one Bedrock call', () => {
  test('are 1 024 tokens and 30 s, under the time budget of the turn', () => {
    expect(GM_MAX_OUTPUT_TOKENS).toBe(1_024);
    expect(GM_CALL_TIMEOUT_MS).toBe(30_000);
    expect(GM_CALL_TIMEOUT_MS).toBeLessThan(DEFAULT_TURN_LIMITS.timeBudgetMs);
  });
});

describe('a refused narration in the open', () => {
  test('still runs the calls of its step, and goes on with the feedback', async () => {
    const { handler, requests, boards } = setup({
      steps: [
        {
          narration: [{ kind: 'speech', speakerId: 'spider', text: 'Ssss.' }],
          toolCalls: [move('a', T1, 2, 1)],
        },
        { narration: say('Listo.') },
      ],
    });
    const reply = ok(await handler(GM, body()));
    expect(reply).toMatchObject({ steps: 2, stop: 'done', refused: true });
    expect(boards.moves).toHaveLength(1);
    expect(requests[1]?.context.at(-1)?.content).not.toContain('were not taken');
  });

  test('keeps asking up to the steps of the turn', async () => {
    const { handler, requests } = setup({
      steps: () => ({ narration: [{ kind: 'speech', speakerId: 'spider', text: 'Ssss.' }] }),
    });
    expect(ok(await handler(GM, body()))).toMatchObject({ steps: 4, stop: 'max_steps' });
    expect(requests).toHaveLength(4);
  });
});

describe('a table with a copilot', () => {
  const copilot = (over: Partial<Options> = {}) =>
    setup({
      scene: { blocks: [], speakerIds: [T2], gmMode: 'copiloto' },
      ...over,
    });
  const proposed = (reply: GmTurnReply) => {
    if (!reply.ok || !('proposed' in reply)) throw new Error('expected a proposal');
    return reply;
  };

  test('keeps the narration and the calls as a proposal, with the names it mentions, and shows nothing', async () => {
    const { handler, proposals, boards, rolls } = copilot({
      steps: [
        {
          narration: [
            { kind: 'narration', text: 'La puerta cruje.' },
            { kind: 'speech', speakerId: T2, text: 'Alto.' },
          ],
          toolCalls: [move('m1', T1, 3, 1), rollCall('r1')],
        },
      ],
    });
    const reply = proposed(await handler(GM, body({ input: 'Ana abre la puerta.' })));
    expect(reply).toStrictEqual({
      ok: true,
      actor: 'ia',
      proposed: true,
      proposalId: proposals.kept[0]?.id,
      steps: 1,
      stop: 'done',
    });
    expect(proposals.kept).toHaveLength(1);
    expect(proposals.kept[0]).toMatchObject({
      campaignId: CAMPAIGN,
      boardId: BOARD,
      requestedBy: GM,
      input: 'Ana abre la puerta.',
      status: 'pending',
      blocks: [
        { kind: 'narration', text: 'La puerta cruje.' },
        { kind: 'speech', speakerId: T2, text: 'Alto.' },
      ],
      calls: [
        { id: 'm1', name: 'move_token', args: { tokenId: T1, x: 3, y: 1 } },
        { id: 'r1', name: 'request_roll' },
      ],
      names: { [T1]: 'Aldara', [T2]: 'Bran' },
    });
    expect(proposals.published).toHaveLength(0);
    expect(rolls.rows).toHaveLength(0);
    expect((await boards.load(BOARD))?.tokens.find((token) => token.id === T1)?.x).toBe(1);
  });

  test('keeps a rest as a proposal and rests nobody until the gm approves it', async () => {
    const { handler, proposals, rested } = copilot({
      steps: [
        {
          narration: say('Acampan junto al fuego.'),
          toolCalls: [{ id: 'z1', name: 'rest', arguments: { kind: 'long', day: 3 } }],
        },
      ],
    });
    proposed(await handler(GM, body()));
    expect(proposals.kept[0]?.calls).toStrictEqual([
      { id: 'z1', name: 'rest', args: { kind: 'long', day: 3 } },
    ]);
    expect(rested).toStrictEqual([]);
  });

  test('a narration alone is a proposal that is done after one step', async () => {
    const { handler, requests, proposals } = copilot({ steps: [{ narration: say('Silencio.') }] });
    const reply = proposed(await handler(GM, body()));
    expect(reply.stop).toBe('done');
    expect(requests).toHaveLength(1);
    expect(proposals.kept[0]?.input).toBeNull();
  });

  test('asks the model once even when its calls would have asked for another step', async () => {
    const { handler, requests } = copilot({
      steps: (index) => ({ narration: say(`Step ${index}`), toolCalls: [move('m1', T1, 3, 1)] }),
    });
    proposed(await handler(GM, body()));
    expect(requests).toHaveLength(1);
  });

  test('books and settles the spend of the call as any turn', async () => {
    const { handler, queries, inserted } = copilot({ steps: [{ narration: say('Hola.') }] });
    proposed(await handler(GM, body()));
    expect(queries).toHaveLength(1);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]?.role).toBe('gm');
  });

  test('a new proposal replaces the one that was waiting', async () => {
    const { handler, proposals } = copilot({
      steps: [{ narration: say('Una.') }, { narration: say('Otra.') }],
    });
    proposed(await handler(GM, body()));
    proposed(await handler(GM, body()));
    expect(proposals.kept.map((item) => item.status)).toStrictEqual(['discarded', 'pending']);
  });

  test('an answer with nothing to propose is invalid_reply and keeps nothing', async () => {
    const { handler, proposals } = copilot({
      steps: () => ({ narration: [{ kind: 'shout', text: 'x' }], toolCalls: [] }),
    });
    expect(await handler(GM, body())).toStrictEqual({ ok: false, error: 'invalid_reply' });
    expect(proposals.kept).toHaveLength(0);
  });

  test('calls alone are a proposal', async () => {
    const { handler, proposals } = copilot({
      steps: [{ narration: [], toolCalls: [move('m1', T1, 3, 1)] }],
    });
    proposed(await handler(GM, body()));
    expect(proposals.kept[0]?.blocks).toStrictEqual([]);
  });

  test('a call that does not fit its tool is left out, as it would be run', async () => {
    const { handler, proposals } = copilot({
      steps: [
        {
          narration: say('Hola.'),
          toolCalls: [{ id: 'bad', name: 'move_token', arguments: { tokenId: T1 } }],
        },
      ],
    });
    proposed(await handler(GM, body()));
    expect(proposals.kept[0]?.calls).toStrictEqual([]);
  });

  test('a model that fails answers its error and keeps nothing', async () => {
    const { handler, proposals } = copilot({ steps: [{ error: 'timeout' }] });
    expect(await handler(GM, body())).toStrictEqual({ ok: false, error: 'timeout' });
    expect(proposals.kept).toHaveLength(0);
  });

  test('a board that has gone by the time it is kept still gets its proposal, with no names', async () => {
    const { handler, proposals, boards } = copilot({
      steps: () => {
        boards.load = async () => null;
        return { narration: say('Hola.') };
      },
    });
    proposed(await handler(GM, body()));
    expect(proposals.kept[0]?.names).toStrictEqual({});
  });

  test('a store that cannot keep it is unavailable', async () => {
    const { handler, proposals } = copilot({ steps: [{ narration: say('Hola.') }] });
    proposals.create = async () => ({ ok: false });
    expect(await handler(GM, body())).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test("a player cannot ask for one, and the board must be the campaign's", async () => {
    const { handler, proposals } = copilot();
    expect(await handler('u1', body())).toStrictEqual({ ok: false, error: 'not_found' });
    expect(proposals.kept).toHaveLength(0);
  });

  describe('a narration that the code refuses', () => {
    const spider = [
      { kind: 'narration', text: 'Una araña baja del techo.' },
      { kind: 'speech', speakerId: 'spider', text: 'Ssss.' },
    ];

    test('is asked for again once, and the proposal is the second answer alone', async () => {
      const { handler, requests, proposals, boards } = copilot({
        steps: [
          { narration: spider, toolCalls: [move('lost', T1, 3, 1), rollCall('lostroll')] },
          { narration: say('Aldara ataca.'), toolCalls: [move('kept', T1, 2, 1)] },
        ],
      });
      const reply = proposed(await handler(GM, body()));
      expect(requests).toHaveLength(2);
      expect(reply).toMatchObject({ steps: 2, stop: 'done' });
      expect(proposals.kept).toHaveLength(1);
      expect(proposals.kept[0]?.blocks).toStrictEqual([
        { kind: 'narration', text: 'Aldara ataca.' },
      ]);
      expect(proposals.kept[0]?.calls.map((call) => call.id)).toStrictEqual(['kept']);
      expect(boards.moves).toHaveLength(0);
    });

    test('goes back to the model with why, and with the calls that were not taken', async () => {
      const { handler, requests } = copilot({
        steps: [
          { narration: spider, toolCalls: [move('lost', T1, 3, 1)] },
          { narration: say('Hola.') },
        ],
      });
      proposed(await handler(GM, body()));
      expect(requests[0]?.context).toStrictEqual([]);
      const feedback = requests[1]?.context.at(-1)?.content ?? '';
      expect(feedback).toContain('Step 1:');
      expect(feedback).toContain('- narration refused:');
      expect(feedback).toContain('the tool calls of this step were not taken');
      expect(feedback).not.toContain('lost');
    });

    test('twice is invalid_reply after two calls to the model, both booked and settled', async () => {
      const { handler, requests, proposals, queries, inserted } = copilot({
        steps: [
          { narration: spider, toolCalls: [move('a', T1, 3, 1)] },
          { narration: spider, toolCalls: [move('b', T1, 3, 1)] },
          { narration: say('Never asked.') },
        ],
      });
      expect(await handler(GM, body())).toStrictEqual({ ok: false, error: 'invalid_reply' });
      expect(requests).toHaveLength(2);
      expect(queries).toHaveLength(2);
      expect(inserted).toHaveLength(2);
      expect(proposals.kept).toHaveLength(0);
    });

    test('is not asked for again when the first answer is good', async () => {
      const { handler, requests } = copilot({ steps: [{ narration: say('Hola.') }] });
      proposed(await handler(GM, body()));
      expect(requests).toHaveLength(1);
    });
  });
});

describe('the turns without the check of the request', () => {
  const scene = { blocks: [], speakerIds: ['npc-1'] };
  const context = (extra: object = {}) => ({
    userId: 'someone-else',
    campaignId: CAMPAIGN,
    boardId: BOARD,
    input: 'The party enters.',
    limits: { ...DEFAULT_TURN_LIMITS, estimateMicrousd: 100 },
    ...extra,
  });

  test('play a turn for anyone, without asking the access or the scene', async () => {
    const { deps, requests, queries, loads, boards } = setup({
      steps: [{ narration: say('Hola.'), toolCalls: [move('m1', T1, 3, 1)] }, {}],
    });
    const reply = await playGmTurn(deps, context(), scene);
    expect(reply).toMatchObject({ ok: true, actor: 'ia', steps: 2, stop: 'done' });
    expect(loads).toHaveLength(0);
    expect(queries).toStrictEqual([{ userId: 'someone-else' }, { userId: 'someone-else' }]);
    expect(requests[0]?.role).toBe('gm');
    expect(boards.moves).toHaveLength(0);
    expect(reply).toMatchObject({ tools: [{ id: 'm1', ok: false }] });
  });

  test('play a turn within the limits of the context, not those of the deps', async () => {
    const { deps, requests } = setup({
      steps: (index) => ({ narration: say(`Step ${index}`), toolCalls: [rollCall(`r${index}`)] }),
    });
    const reply = await playGmTurn(
      deps,
      context({ limits: { ...deps.limits, maxSteps: 1 } }),
      scene,
    );
    expect(reply).toMatchObject({ steps: 1, stop: 'max_steps' });
    expect(requests).toHaveLength(1);
  });

  test('play a turn that only lets the speakers of the scene talk', async () => {
    const { deps, requests } = setup({
      steps: [
        { narration: [{ kind: 'speech', speakerId: 'nobody', text: 'Hi' }] },
        { narration: say('Fine.') },
      ],
    });
    const reply = await playGmTurn(deps, context(), scene);
    expect(reply).toMatchObject({ ok: true, steps: 2 });
    expect(requests).toHaveLength(2);
  });

  describe('that reveal a token and speak for it in the same answer', () => {
    const speech = [{ kind: 'speech' as const, speakerId: HIDDEN_FOE, text: '¿Quién va?' }];
    const reveal = { id: 'v1', name: 'reveal', arguments: { tokenId: HIDDEN_FOE } };
    const turn = (
      hiddenSpeakerIds: string[] | undefined,
      calls: (typeof reveal)[],
      userId = GM,
    ) => {
      const { deps } = setup({
        steps: [{ narration: speech, toolCalls: calls }, { narration: say('Fin.') }],
      });
      return playGmTurn(deps, context({ userId }), {
        ...scene,
        ...(hiddenSpeakerIds && { hiddenSpeakerIds }),
      });
    };
    const spoken = async (reply: ReturnType<typeof turn>) =>
      ok(await reply).blocks.some(({ kind }) => kind === 'speech');

    test('are heard when the token may speak', async () => {
      expect(await spoken(turn([HIDDEN_FOE], [reveal]))).toBe(true);
    });

    test('are not when it cannot speak, or was not revealed', async () => {
      expect(await spoken(turn([T2], [reveal]))).toBe(false);
      expect(await spoken(turn(undefined, [reveal]))).toBe(false);
      expect(await spoken(turn([HIDDEN_FOE], []))).toBe(false);
      expect(await spoken(turn([HIDDEN_FOE], [reveal], 'someone-else'))).toBe(false);
      const moved = {
        id: 'm1',
        name: 'move_token',
        arguments: { tokenId: HIDDEN_FOE, x: 5, y: 5 },
      };
      expect(await spoken(turn([HIDDEN_FOE], [moved as never]))).toBe(false);
    });
  });

  test('tell the model who its calls were about, by the names of the scene', async () => {
    const { deps, requests } = setup({
      steps: [
        {
          toolCalls: [
            { id: 'a', name: 'attack', arguments: { tokenId: T1, targetId: T2, entry: 'Golpe' } },
            { id: 's', name: 'force_save', arguments: { tokenId: T1, targetIds: [T2, 'x', T1] } },
            { id: 'n', name: 'dance', arguments: null },
          ],
        },
        { narration: say('Fin.') },
      ],
    });
    await playGmTurn(deps, context(), { ...scene, names: { [T1]: 'Aldara', [T2]: 'El "Tuerto"' } });
    const told = requests[1]?.context.at(-1)?.content.split('\n').slice(2);
    expect(told?.map((line) => line.split(': error')[0])).toStrictEqual([
      '- a attack (tokenId is "Aldara", targetId is "El \\"Tuerto\\"")',
      '- s unknown tool (tokenId is "Aldara", targetIds is "El \\"Tuerto\\"" and "Aldara")',
      '- n unknown tool',
    ]);
  });

  const GALLERY =
    'El pasaje desemboca en una galería larga y estrecha con doce hornacinas talladas, cada una con su vela.';

  test('play keeps one narration block, the last, and logs the rest', async () => {
    const { deps, logs } = setup({
      steps: [
        {
          narration: [
            { kind: 'narration', text: 'Primera.' },
            { kind: 'speech', speakerId: 'npc-1', text: 'Alto.' },
            { kind: 'narration', text: '¿Qué hacéis?' },
          ],
        },
      ],
    });
    const reply = ok(await playGmTurn(deps, context(), scene));
    expect(reply.blocks).toStrictEqual([
      { kind: 'speech', speakerId: 'npc-1', text: 'Alto.' },
      { kind: 'narration', text: '¿Qué hacéis?' },
    ]);
    expect(reply.spoke).toStrictEqual([{ type: 'Spoke', speakerId: 'npc-1', text: 'Alto.' }]);
    expect(logs).toStrictEqual(['narration_surplus_dropped']);
  });

  test('play drops a narration that repeats the lines the table read, and logs it', async () => {
    const { deps, logs } = setup({
      steps: [{ narration: [...say(GALLERY), ...say('¿Qué hacéis?')] }],
    });
    const reply = ok(await playGmTurn(deps, context({ earlier: [GALLERY] }), scene));
    expect(reply.blocks).toStrictEqual([{ kind: 'narration', text: '¿Qué hacéis?' }]);
    expect(logs).toStrictEqual(['narration_repeat_dropped']);
  });

  test('propose keeps the narration shaped the same way', async () => {
    const { deps, proposals } = setup({
      steps: [{ narration: [...say(GALLERY), ...say('¿Qué hacéis?')] }],
    });
    await proposeGmTurn(deps, context({ earlier: [GALLERY] }), scene);
    expect(proposals.kept[0]?.blocks).toStrictEqual([{ kind: 'narration', text: '¿Qué hacéis?' }]);
  });

  test('propose keeps the input, the person and the calls of the turn, and runs nothing', async () => {
    const { deps, proposals, boards, requests } = setup({
      steps: [{ narration: say('Hola.'), toolCalls: [move('m1', T1, 3, 1)] }],
    });
    const reply = await proposeGmTurn(deps, context(), scene);
    expect(reply).toMatchObject({ ok: true, proposed: true, steps: 1, stop: 'done' });
    expect(requests).toHaveLength(1);
    expect(proposals.kept).toHaveLength(1);
    expect(proposals.kept[0]).toMatchObject({
      campaignId: CAMPAIGN,
      boardId: BOARD,
      requestedBy: 'someone-else',
      input: 'The party enters.',
    });
    expect(proposals.kept[0]?.calls.map((call) => call.id)).toStrictEqual(['m1']);
    expect(boards.moves).toHaveLength(0);
  });

  test('propose keeps a null input as null', async () => {
    const { deps, proposals } = setup({ steps: [{ narration: say('Hola.') }] });
    await proposeGmTurn(deps, context({ input: null }), scene);
    expect(proposals.kept[0]?.input).toBeNull();
  });

  test('propose never goes past two steps, whatever the limits of the context', async () => {
    const { deps, requests } = setup({
      steps: [
        { narration: [{ kind: 'speech', speakerId: 'nobody', text: 'Hi' }] },
        { narration: [{ kind: 'speech', speakerId: 'nobody', text: 'Hi' }] },
        { narration: say('Never.') },
      ],
    });
    const reply = await proposeGmTurn(
      deps,
      context({ limits: { ...deps.limits, maxSteps: 4 } }),
      scene,
    );
    expect(reply).toStrictEqual({ ok: false, error: 'invalid_reply' });
    expect(requests).toHaveLength(2);
  });

  test('propose uses the other limits of the context', async () => {
    const { deps } = setup({ steps: [{ narration: say('Hola.') }] });
    const reply = await proposeGmTurn(
      deps,
      context({ limits: { ...deps.limits, estimateMicrousd: 10_000_000 } }),
      scene,
    );
    expect(reply).toMatchObject({ ok: false, error: 'out_of_budget' });
  });
});

describe('the turns of a combat', () => {
  const scene = { blocks: [], speakerIds: ['npc-1'] };
  const context = (extra: object = {}) => ({
    userId: 'gm',
    campaignId: CAMPAIGN,
    boardId: BOARD,
    input: null,
    limits: { ...DEFAULT_TURN_LIMITS, estimateMicrousd: 100 },
    ...extra,
  });
  const attack = (id: string): RawToolCall => ({
    id,
    name: 'attack',
    arguments: { tokenId: T1, targetId: T2, entry: 'Garras' },
  });
  const names = (tools: readonly unknown[]) => tools.map((tool) => (tool as { name: string }).name);

  test('offer the tools of a combat, and the others when there is none', async () => {
    const outside = setup({ steps: [{}] });
    await playGmTurn(outside.deps, context(), scene);
    expect(names(outside.requests[0]?.tools ?? [])).toStrictEqual(names(GM_TOOLS));
    const inside = setup({ steps: [{}] });
    await playGmTurn(
      inside.deps,
      context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false } }),
      scene,
    );
    expect(names(inside.requests[0]?.tools ?? [])).toStrictEqual(names(GM_COMBAT_TOOLS));
  });

  test('run the calls of a step under keys of the step, so a retried step acts once', async () => {
    const { deps, combat } = setup({
      steps: [{ toolCalls: [attack('a1'), attack('a2')] }, {}],
    });
    await playGmTurn(
      deps,
      context({
        stepKey: 'step-9',
        combat: { combatId: 'k1', round: 1, position: 1, plays: false },
      }),
      scene,
    );
    expect(combat.calls.map(({ method, args }) => [method, args[1]])).toStrictEqual([
      ['act', 'step-9:1:0'],
      ['act', 'step-9:1:1'],
    ]);
  });

  test('rest the party under the key of the step out of a combat, and refuse a rest in one', async () => {
    const rest: RawToolCall = { id: 'z1', name: 'rest', arguments: { kind: 'short', day: 3 } };
    const outside = setup({ steps: [{ toolCalls: [rest] }, {}] });
    const reply = await playGmTurn(outside.deps, context({ stepKey: 'step-9' }), scene);
    expect(reply).toMatchObject({
      tools: [{ id: 'z1', name: 'rest', ok: true, data: { day: 4 } }],
    });
    expect(outside.rested).toStrictEqual([
      {
        campaignId: CAMPAIGN,
        requestKey: await uuidFromKey(webCryptoSha256, 'step-9:1:0', 0),
        day: 3,
        kind: 'short',
      },
    ]);
    const inside = setup({ steps: [{ toolCalls: [rest] }, {}] });
    const refused = await playGmTurn(
      inside.deps,
      context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false } }),
      scene,
    );
    expect(refused).toMatchObject({ tools: [{ id: 'z1', ok: false, code: 'invalid_call' }] });
    expect(inside.rested).toStrictEqual([]);
  });

  test('give the calls keys of their own when the turn has no key to derive them from', async () => {
    const { deps, combat } = setup({ steps: [{ toolCalls: [attack('a1')] }, {}] });
    await playGmTurn(
      deps,
      context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false } }),
      scene,
    );
    expect(combat.calls.map(({ args }) => args[1])).toStrictEqual([
      'e0000000-0000-4000-8000-000000000001',
    ]);
  });

  test('let a turn that plays a creature act only with the creatures of its slot', async () => {
    const { deps, combat } = setup({ steps: [{ toolCalls: [attack('a1')] }, {}] });
    combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T2] };
    const reply = await playGmTurn(
      deps,
      context({
        stepKey: 'step-9',
        combat: { combatId: 'k1', round: 1, position: 1, plays: true },
      }),
      scene,
    );
    expect(reply).toMatchObject({ tools: [{ id: 'a1', ok: false, code: 'not_your_turn' }] });
    expect(combat.calls.map(({ method }) => method)).toStrictEqual(['turn']);
  });

  test('let a turn that plays no creature act with anyone', async () => {
    const { deps, combat } = setup({ steps: [{ toolCalls: [attack('a1')] }, {}] });
    const reply = await playGmTurn(
      deps,
      context({ stepKey: 'k', combat: { combatId: 'k1', round: 1, position: 1, plays: false } }),
      scene,
    );
    expect(reply).toMatchObject({ tools: [{ id: 'a1', ok: false, code: 'no_combat' }] });
    expect(combat.calls.map(({ method }) => method)).toStrictEqual(['act']);
  });

  test('are proposed with the tools of the combat too', async () => {
    const { deps, requests } = setup({ steps: [{ narration: say('Hola.') }] });
    await proposeGmTurn(
      deps,
      context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false } }),
      scene,
    );
    expect(names(requests[0]?.tools ?? [])).toStrictEqual(names(GM_COMBAT_TOOLS));
  });
});
