import { describe, expect, test, vi } from 'vitest';
import { GM_COMBAT_TOOLS, GM_TOOLS } from '../../../src/application/ai/gmTools';
import { spokeEvents, validateNarration } from '../../../src/application/ai/narration';
import { validateToolCall } from '../../../src/application/ai/validateToolCall';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { PRICES } from '../../../src/domain/ai/CostLedger';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import { createScriptedGameMaster } from '../../../src/infrastructure/ai/scriptedGameMaster';
import type { GiveAward } from '../../../src/server/ai/award';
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
import { fail, succeed } from '../../../src/server/ai/toolResult';
import { createMoveHandler } from '../../../src/server/board/moveHandler';
import { createPatchHandler } from '../../../src/server/board/patchHandler';
import type { EffectReply } from '../../../src/server/combat/effectHandler';
import { createRollHandler } from '../../../src/server/dice/rollHandler';
import { createFakeAiCombat } from '../../fakes/fakeAiCombat';
import { createFakeProposalStore } from '../../fakes/fakeProposalStore';
import { createFakeRollStore } from '../../fakes/fakeRollStore';
import { createFakeSearch } from '../../fakes/fakeSearch';
import { createFakeSpendReserver } from '../../fakes/fakeSpendReserver';
import { noTravel } from '../../fakes/fakeTravel';
import { noConcentration, noLastingEffect } from '../../fakes/noConcentration';
import { noDoors } from '../../fakes/noDoors';
import { noGift } from '../../fakes/noGift';
import { noRest } from '../../fakes/noRest';
import { noRollEvents } from '../../fakes/rollEvents';
import { sequenceRng } from '../../fakes/sequenceRng';
import { board, boardToken, FOE, HIDDEN_FOE, T1, T2, table } from '../board/boardFixtures';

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
      ...noDoors,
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
    endConcentration: noConcentration,
    keepEffect: noLastingEffect,
    lostSpells: () => [],
    rest: async (_userId, body) => {
      rested.push(body);
      return { ok: true, day: 4 };
    },
    combat,
    sha256: webCryptoSha256,
    combatTools: GM_COMBAT_TOOLS,
    ...noDoors,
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
        ...noDoors,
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
      endConcentration: noConcentration,
      keepEffect: noLastingEffect,
      lostSpells: () => [],
      combat: createFakeAiCombat(),
      sha256: webCryptoSha256,
      combatTools: GM_COMBAT_TOOLS,
      ...noDoors,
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

  test('a null input is asked for as null', async () => {
    const { handler, loads } = setup();
    await handler(GM, body());
    expect(loads).toStrictEqual([
      { campaignId: CAMPAIGN, boardId: BOARD, userId: GM, input: null },
    ]);
  });

  test('every step after the first reads what happened to the calls so far, never cached', async () => {
    const { handler, requests } = setup({
      boardOverrides: { tokens: [boardToken({ id: T1, x: 1, y: 1 })] },
      steps: [
        {
          toolCalls: [
            { id: 'a', name: 'move_token', arguments: { tokenId: T1, x: 59, y: 1, free: true } },
            { id: 'b', name: 'dance', arguments: {} },
          ],
        },
        { narration: 'oops', toolCalls: [move('c', T1, 2, 1), rollCall('d')] },
        { narration: say('Done.') },
      ],
    });
    await handler(GM, body());
    const header =
      'What happened to your calls so far in this turn. Fix every error and go on, or answer without tool calls when the scene is done.';
    const first = [
      'Step 1:',
      '- a move_token: error move_refused {"reason":"out_of_bounds","step":0}',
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
          '- the calls of this step that went well are done: send the narration again, and none of those calls',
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
      boardOverrides: { tokens: [boardToken({ id: T1, x: 1, y: 1 })] },
      steps: [
        {
          toolCalls: [
            { id: 'bad', name: 'move_token', arguments: { tokenId: T1, x: 59, y: 1, free: true } },
          ],
        },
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
        data: { reason: 'out_of_bounds', step: 0 },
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
      endConcentration: noConcentration,
      keepEffect: noLastingEffect,
      lostSpells: () => [],
      combat: createFakeAiCombat(),
      sha256: webCryptoSha256,
      combatTools: GM_COMBAT_TOOLS,
      ...noDoors,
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
  test.each(['out_of_budget'] as const)(
    'in the first step %s is the error of the turn and nothing is recorded',
    async (error) => {
      const { handler, inserted } = setup({ steps: [{ error }] });
      expect(await handler(GM, body())).toStrictEqual({ ok: false, error });
      expect(inserted).toHaveLength(0);
    },
  );

  test.each(['out_of_budget'] as const)(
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

  test('books and settles the spend of the call as any turn', async () => {
    const { handler, queries, inserted } = copilot({ steps: [{ narration: say('Hola.') }] });
    proposed(await handler(GM, body()));
    expect(queries).toHaveLength(1);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]?.role).toBe('gm');
  });

  test('calls alone are a proposal', async () => {
    const { handler, proposals } = copilot({
      steps: [{ narration: [], toolCalls: [move('m1', T1, 3, 1)] }],
    });
    proposed(await handler(GM, body()));
    expect(proposals.kept[0]?.blocks).toStrictEqual([]);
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
      const lonely = [{ kind: 'speech', speakerId: 'nobody', text: 'Hola.' }];
      const { handler, requests, proposals, queries, inserted } = copilot({
        steps: [
          { narration: lonely, toolCalls: [move('a', T1, 3, 1)] },
          { narration: lonely, toolCalls: [move('b', T1, 3, 1)] },
          { narration: say('Never asked.') },
        ],
      });
      expect(await handler(GM, body())).toStrictEqual({ ok: false, error: 'invalid_reply' });
      expect(requests).toHaveLength(2);
      expect(queries).toHaveLength(2);
      expect(inserted).toHaveLength(2);
      expect(proposals.kept).toHaveLength(0);
    });

    test('twice is invalid_reply when what is told is not even a list', async () => {
      const { handler, requests } = copilot({
        steps: [{ narration: 'Hola.' }, { narration: 'Hola.' }],
      });
      expect(await handler(GM, body())).toStrictEqual({ ok: false, error: 'invalid_reply' });
      expect(requests).toHaveLength(2);
    });

    test('twice leaves out only what is wrong, and proposes the rest', async () => {
      const mixed = [
        { kind: 'narration', text: 'La araña baja.' },
        { kind: 'speech', speakerId: 'nobody', text: 'Hola.' },
        { kind: 'narration', text: 'Se detiene.' },
      ];
      const { handler, requests, proposals } = copilot({
        steps: [{ narration: mixed }, { narration: mixed }],
      });
      proposed(await handler(GM, body()));
      expect(requests).toHaveLength(2);
      expect(proposals.kept[0]?.blocks).toStrictEqual([
        { kind: 'narration', text: 'La araña baja.' },
        { kind: 'narration', text: 'Se detiene.' },
      ]);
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

  test('are said to be done, when the narration is refused, only if one of them was', async () => {
    const give = (id: string, name: string) => ({
      id,
      name: 'give_item',
      arguments: { characterId: 'c1', name },
    });
    const feedbackOf = async (...names: string[]) => {
      const { deps, requests } = setup({
        steps: [
          { narration: 'x', toolCalls: names.map((name, index) => give(`g${index}`, name)) },
          { narration: say('Fin.') },
        ],
      });
      const award: GiveAward = async (_context, call) =>
        call.args.name === 'Llave' ? succeed(call, {}) : fail(call, 'unavailable');
      await playGmTurn({ ...deps, award }, context(), scene);
      return requests[1]?.context.at(-1)?.content ?? '';
    };
    const done = 'the calls of this step that went well are done';
    expect(await feedbackOf('Cuerda', 'Llave')).toContain(done);
    expect(await feedbackOf('Cuerda')).not.toContain(done);
  });

  test('hand over the same thing once, however many times they ask for it', async () => {
    const give = (id: string, name: string) => ({
      id,
      name: 'give_item',
      arguments: { characterId: 'c1', name },
    });
    const { deps, requests } = setup({
      steps: [
        { narration: 'x', toolCalls: [give('g1', 'Llave'), give('g2', 'Cuerda')] },
        { toolCalls: [give('g3', 'Llave')] },
        { narration: say('Fin.') },
      ],
    });
    const given: unknown[] = [];
    const award: GiveAward = async (_context, call) => {
      given.push(call.args.name);
      return succeed(call, {});
    };
    await playGmTurn({ ...deps, award }, context(), scene);
    expect(given).toStrictEqual(['Llave', 'Cuerda']);
    expect(requests[2]?.context.at(-1)?.content).toContain(
      '- g3 give_item: error already_done {} (this same call went well before in this turn: never send it again)',
    );
  });

  test('may ask again for what was refused', async () => {
    const give = { id: 'g1', name: 'give_item', arguments: { characterId: 'c1', name: 'Llave' } };
    const { deps } = setup({ steps: [{ toolCalls: [give] }, { toolCalls: [give] }] });
    let asked = 0;
    const award: GiveAward = async (_context, call) => {
      asked += 1;
      return fail(call, 'unavailable');
    };
    await playGmTurn({ ...deps, award }, context(), scene);
    expect(asked).toBe(2);
  });

  describe('that bring somebody into sight and speak for them', () => {
    const spoken = async (unseenSpeakerIds: string[] | undefined, appears?: string) => {
      const { deps, boards } = setup({
        steps: [
          { toolCalls: [{ id: 'm1', name: 'move_token', arguments: { tokenId: T1, x: 2, y: 1 } }] },
          { narration: [{ kind: 'speech', speakerId: T2, text: 'Buenas tardes.' }] },
          { narration: say('Fin.') },
        ],
      });
      let walked = false;
      const load = boards.load.bind(boards);
      boards.load = async (id) => {
        const loaded = await load(id);
        const shown = (token: BoardToken) =>
          token.id === T1
            ? token
            : {
                ...token,
                side: 'neutral' as const,
                visibleToParty: walked && token.id === appears,
              };
        return loaded && { ...loaded, tokens: loaded.tokens.map(shown) };
      };
      const move: typeof deps.move = async (...asked) => {
        walked = true;
        return deps.move(...asked);
      };
      const reply = await playGmTurn({ ...deps, move }, context({ userId: GM }), {
        ...scene,
        ...(unseenSpeakerIds && { unseenSpeakerIds }),
      });
      return ok(reply).blocks.some(({ kind }) => kind === 'speech');
    };

    test('are heard when the one who appears may speak', async () => {
      expect(await spoken(['npc-9', T2], T2)).toBe(true);
    });

    test('are not when it cannot speak, or is not in sight yet', async () => {
      expect(await spoken(['npc-9'], T2)).toBe(false);
      expect(await spoken(undefined, T2)).toBe(false);
      expect(await spoken([T2])).toBe(false);
      expect(await spoken([T2], FOE)).toBe(false);
    });
  });

  describe('that bring somebody in and speak for them', () => {
    const NEW = 'a9000000-0000-4000-8000-000000000001';
    const spoken = async (speaks: boolean, name = 'spawn_token') => {
      const { deps } = setup({
        steps: [
          {
            narration: [{ kind: 'speech' as const, speakerId: NEW, text: '¡No me hagáis daño!' }],
            toolCalls: [
              {
                id: 'n1',
                name,
                arguments: { side: 'foe', label: 'Rufo', creature: 'Bandido', x: 5, y: 5 },
              },
            ],
          },
          { narration: say('Fin.') },
        ],
      });
      const reply = await playGmTurn(
        {
          ...deps,
          creatureCalled: async () => ({ id: 'bandit', sizes: ['medium'], speaks }),
          placeMany: async () => ({ ok: true, version: 2, tokenIds: [NEW], tokens: [] }),
        },
        context(),
        scene,
      );
      return ok(reply).blocks.some(({ kind }) => kind === 'speech');
    };

    test('are heard when they can speak, and only once they are there', async () => {
      expect(await spoken(true)).toBe(true);
      expect(await spoken(false)).toBe(false);
      expect(await spoken(true, 'dance')).toBe(false);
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

  test('play keeps every narration block of the last answer, in order', async () => {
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
      { kind: 'narration', text: 'Primera.' },
      { kind: 'speech', speakerId: 'npc-1', text: 'Alto.' },
      { kind: 'narration', text: '¿Qué hacéis?' },
    ]);
    expect(reply.spoke).toStrictEqual([{ type: 'Spoke', speakerId: 'npc-1', text: 'Alto.' }]);
    expect(logs).toStrictEqual([]);
  });

  test('play drops a narration that repeats the lines the table read, and logs it', async () => {
    const { deps, logs } = setup({
      steps: [{ narration: [...say(GALLERY), ...say('¿Qué hacéis?')] }],
    });
    const reply = ok(await playGmTurn(deps, context({ earlier: [GALLERY] }), scene));
    expect(reply.blocks).toStrictEqual([{ kind: 'narration', text: '¿Qué hacéis?' }]);
    expect(logs).toStrictEqual(['narration_repeat_dropped']);
  });

  test('an answer that only repeats the table is asked for again, once', async () => {
    const { deps, requests } = setup({
      steps: [{ narration: say(GALLERY) }, { narration: say('El goblin levanta el escudo.') }],
    });
    const reply = ok(await playGmTurn(deps, context({ earlier: [GALLERY] }), scene));
    expect(reply).toMatchObject({ steps: 2, stop: 'done' });
    expect(reply.blocks).toStrictEqual(say('El goblin levanta el escudo.'));
    expect(JSON.stringify(requests[1])).toContain(
      'Step 1:\\n- narration refused: the table has read that already. Look at the scene again and tell what comes of what the player has just said, with the calls it needs.',
    );
  });

  test('a table is never left without an answer: said twice again, the last one stays', async () => {
    const { deps, requests } = setup({
      steps: [{ narration: say(GALLERY) }, { narration: [...say(GALLERY), ...say(GALLERY)] }],
    });
    const reply = ok(await playGmTurn(deps, context({ earlier: [GALLERY] }), scene));
    expect(requests).toHaveLength(2);
    expect(reply.blocks).toStrictEqual(say(GALLERY));
    expect(reply.spoke).toStrictEqual([]);
  });

  test('an answer that repeats the table but does something, or speaks, is not asked for again', async () => {
    const acts = setup({
      steps: [{ narration: say(GALLERY), toolCalls: [move('m1', T1, 3, 1)] }, { narration: [] }],
    });
    const acted = ok(await playGmTurn(acts.deps, context({ earlier: [GALLERY] }), scene));
    expect(acted.blocks).toStrictEqual([]);
    expect(JSON.stringify(acts.requests[1])).not.toContain('the table has read that already');
    const silent = setup({ steps: [{ narration: [] }] });
    expect(ok(await playGmTurn(silent.deps, context(), scene)).steps).toBe(1);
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
    expect(names(inside.requests[0]?.tools ?? [])).toStrictEqual(
      names(GM_COMBAT_TOOLS).filter((name) => name !== 'end_turn'),
    );
  });

  describe('that a player gives up', () => {
    const answering = (endTurn: () => void) =>
      context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false }, endTurn });
    const ending = (tokenId: string) => ({
      steps: [{ toolCalls: [{ id: 'e1', name: 'end_turn', arguments: { tokenId } }] }, {}],
    });

    test('offer the way to end it, and ask for it when the character is of the turn', async () => {
      const { deps, combat, requests } = setup(ending(T1));
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      const endTurn = vi.fn();
      await playGmTurn(deps, answering(endTurn), scene);
      expect(names(requests[0]?.tools ?? [])).toStrictEqual(names(GM_COMBAT_TOOLS));
      expect(endTurn).toHaveBeenCalledOnce();
      expect(JSON.stringify(requests[1])).toContain('ok {\\"ends\\":true}');
    });

    const heal: RawToolCall = {
      id: 'h1',
      name: 'heal',
      arguments: { tokenId: T2, amount: 5 },
    };
    const over: RawToolCall = {
      id: 'e1',
      name: 'end_turn',
      arguments: { tokenId: T1 },
    };
    const told = [{ kind: 'narration', text: 'Ana cierra la herida y baja el arma.' }];

    test.each([
      ['ends at once when it is told and nothing of it can surprise', [heal, over], told, 1],
      ['is asked again when nothing was told', [heal, over], [], 2],
      ['is asked again when an answer has to be read', [attack('a1'), over], told, 2],
      ['is asked again when the turn is not given up', [heal], told, 2],
      [
        'is asked again when a call was refused',
        [{ id: 'd1', name: 'take_action', arguments: { tokenId: T1, action: 'dodge' } }, over],
        told,
        2,
      ],
    ])('%s', async (_what, toolCalls, narration, calls) => {
      const { deps, combat, requests } = setup({ steps: [{ toolCalls, narration }, {}] });
      combat.answers.effect = { ok: true, result: { healed: 5 } };
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      const reply = await playGmTurn(deps, answering(vi.fn()), scene);
      expect(requests).toHaveLength(calls);
      expect(reply).toMatchObject({ ok: true, stop: 'done', steps: calls });
    });

    test.each([
      ['Corro hasta Keth.', 0],
      ['Busco la muralla inacabada.', 0],
      ['Doy un repaso a la sala.', 0],
      ['Doy un paso atrás y golpeo.', 0],
      ['Pasamos la puerta.', 0],
      ['Acabo con la sombra.', 0],
      ['Termino con ella.', 0],
      ['Estoy lista para golpear.', 0],
      ['El fin de la sombra ha llegado, golpeo.', 0],
      ['Golpeo y TERMINO mi turno.', 1],
      ['Terminamos.', 1],
      ['Con eso he terminado.', 1],
      ['Doy por terminada la jugada.', 1],
      ['Quiero terminar.', 1],
      ['Acabo mi turno.', 1],
      ['Acabamos aquí.', 1],
      ['He acabado.', 1],
      ['Jugada acabada.', 1],
      ['Voy a acabar.', 1],
      ['Finalizo.', 1],
      ['Finalizamos.', 1],
      ['Quiero finalizar.', 1],
      ['Me escondo, paso.', 1],
      ['Paso', 1],
      ['Paso el turno.', 1],
      ['Pasamos.', 1],
      ['Cedo mi turno.', 1],
      ['¡Listo!', 1],
      ['Lista.', 1],
      ['Fin.', 1],
      ['Nada mas.', 1],
      ['No hago nada más.', 1],
      ['Eso es todo.', 1],
      ['Ya está.', 1],
      ['Ya esta', 1],
      ['I end my turn.', 1],
      ['I pass my turn', 1],
      ['Done', 1],
      ['', 1],
      [undefined, 1],
    ])('is over only when the player has said so: %j', async (wrote, ends) => {
      const { deps, combat, requests } = setup({ steps: [{ toolCalls: [over] }, {}] });
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      const endTurn = vi.fn();
      await playGmTurn(deps, { ...answering(endTurn), wrote }, scene);
      expect(endTurn).toHaveBeenCalledTimes(ends);
      expect(JSON.stringify(requests[1]).includes('error not_given_up {} (the player')).toBe(
        ends === 0,
      );
    });

    test('wait for what was refused to be put right, once', async () => {
      const dodge = { id: 'd1', name: 'take_action', arguments: { tokenId: T1, action: 'dodge' } };
      const { deps, combat, requests } = setup({
        steps: [{ toolCalls: [dodge, heal, over] }, { toolCalls: [over] }, {}],
      });
      combat.answers.effect = { ok: true, result: { healed: 5 } };
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      const endTurn = vi.fn();
      await playGmTurn(deps, answering(endTurn), scene);
      expect(JSON.stringify(requests[1])).toContain('act_refused {} (what the character tried');
      expect(endTurn).toHaveBeenCalledOnce();
    });

    const missile: RawToolCall = {
      id: 'c1',
      name: 'cast_spell',
      arguments: { characterId: 'c1', spellId: 'magic-missile' },
    };
    const harm: RawToolCall = {
      id: 'g1',
      name: 'apply_damage',
      arguments: { tokenId: T2, dice: '3d4+3', damageType: 'force' },
    };

    const coins: RawToolCall = {
      id: 'o1',
      name: 'change_coins',
      arguments: { characterId: 'c1', amount: -1, currency: 'gp' },
    };

    const cast: GiveAward = async (_context, call) => succeed(call, { what: 'Proyectil mágico' });
    const hurt: EffectReply = { ok: true, result: { hitPoints: 5 } };
    const unhurt: EffectReply = { ok: false, error: 'already_dead' };

    test.each([
      ['wait for a spell that nothing has come of, once', cast, hurt, [missile, over], true],
      ['wait for a spell whose damage was refused', cast, unhurt, [missile, harm, over], true],
      ['do not wait for a spell that was dealt', cast, hurt, [missile, harm, over], false],
      ['do not wait for a spell that was not cast', noGift, hurt, [missile, over], false],
      ['do not wait for a turn with no spell in it', cast, hurt, [coins, over], false],
    ])('%s', async (_what, award, effect, toolCalls, waits) => {
      const { deps, combat, requests } = setup({
        steps: [{ toolCalls }, { toolCalls: waits ? [over] : [] }, {}],
      });
      combat.answers.effect = effect;
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      const endTurn = vi.fn();
      await playGmTurn({ ...deps, award }, answering(endTurn), scene);
      expect(JSON.stringify(requests[1]).includes('spell_undone {} (the slot is spent')).toBe(
        waits,
      );
      expect(endTurn).toHaveBeenCalledOnce();
    });

    test('do not wait once the character has managed to act', async () => {
      const { deps, combat, requests } = setup({
        steps: [{ toolCalls: [attack('a1'), over], narration: told }, {}],
      });
      combat.answers.act = { ok: true, round: 1, position: 1 };
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      const endTurn = vi.fn();
      await playGmTurn(deps, answering(endTurn), scene);
      expect(JSON.stringify(requests[1])).not.toContain('act_refused');
      expect(endTurn).toHaveBeenCalledOnce();
    });

    test.each([
      ['of nobody', null],
      ['of another', { combatId: 'k1', round: 1, position: 1, tokenIds: [T2] }],
    ])('refuse it when the turn is %s', async (_whose, turn) => {
      const { deps, combat, requests } = setup(ending(T1));
      combat.answers.turn = turn;
      const endTurn = vi.fn();
      await playGmTurn(deps, answering(endTurn), scene);
      expect(endTurn).not.toHaveBeenCalled();
      expect(JSON.stringify(requests[1])).toContain('not_your_turn');
    });
  });

  describe('whose calls were all refused', () => {
    const fighting = (plays: boolean) =>
      context({
        combat: { combatId: 'k1', round: 1, position: 1, plays },
        limits: { ...DEFAULT_TURN_LIMITS, maxSteps: 2 },
      });
    const swing = (id: string, text: string) => ({ narration: say(text), toolCalls: [attack(id)] });
    const playing = async (plays: boolean, steps: ReturnType<typeof swing>[]) => {
      const { deps, combat } = setup({ steps });
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      return ok(await playGmTurn(deps, fighting(plays), scene)).blocks;
    };

    test('do not tell a blow of a creature that never came', async () => {
      expect(
        await playing(true, [swing('a1', 'El goblin ataca.'), swing('a2', 'El goblin insiste.')]),
      ).toStrictEqual([]);
    });

    test('keep what was told before of what did happen', async () => {
      const { deps, combat } = setup({
        steps: [
          {
            narration: say('El goblin acierta.'),
            toolCalls: [attack('a1'), { id: 'y', name: 'dance', arguments: {} }],
          },
          {
            narration: say('El goblin te alcanza de nuevo.'),
            toolCalls: [{ id: 'z', name: 'dance', arguments: {} }],
          },
        ],
      });
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      combat.answers.act = { ok: true, round: 1, position: 1 };
      expect(ok(await playGmTurn(deps, fighting(true), scene)).blocks).toStrictEqual(
        say('El goblin acierta.'),
      );
    });

    test('still answer a player, who waits for one', async () => {
      expect(
        await playing(false, [swing('a1', 'Atacas al goblin.'), swing('a2', 'Vuelves a atacar.')]),
      ).toStrictEqual(say('Vuelves a atacar.'));
    });
  });

  describe('with several blows in one answer', () => {
    const fighting = () =>
      context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false } });
    const landed = (fell?: 'down') => ({
      ok: true as const,
      round: 1,
      position: 1,
      attack: { total: 17, natural: 12, outcome: 'hit' as const, damage: 7, ...(fell && { fell }) },
    });
    const at = (id: string, targetId: string): RawToolCall => ({
      id,
      name: 'attack',
      arguments: { tokenId: T1, targetId, entry: 'Garras' },
    });
    const heal: RawToolCall = { id: 'h1', name: 'heal', arguments: { tokenId: T2, amount: 5 } };

    describe('sent with a spell', () => {
      const cast = (id: string): RawToolCall => ({
        id,
        name: 'cast_spell',
        arguments: { characterId: 'c1', spellId: 'cure-wounds' },
      });
      const effects = async (toolCalls: RawToolCall[], codes: (string | undefined)[]) => {
        const { deps, combat } = setup({ steps: [{ toolCalls }, {}] });
        const award: GiveAward = async (_context, call) => {
          const code = codes.shift();
          return code === undefined ? succeed(call, {}) : fail(call, code);
        };
        await playGmTurn({ ...deps, award }, fighting(), scene);
        return combat.calls.map(({ method }) => method);
      };

      test('do nothing when it was refused, but a blow with a weapon still lands', async () => {
        const { deps, combat, requests } = setup({
          steps: [{ toolCalls: [cast('s1'), heal, at('a1', T2)] }, {}],
        });
        combat.answers.act = landed();
        const award: GiveAward = async (_context, call) => fail(call, 'spell_not_ready');
        await playGmTurn({ ...deps, award }, fighting(), scene);
        expect(combat.calls.map(({ method }) => method)).toStrictEqual(['act']);
        expect(requests[1]?.context.at(-1)?.content).toContain(
          'h1 unknown tool: error spell_refused {} (the spell sent before it in this answer was refused, so it does nothing: send it again only if it comes from something else)',
        );
      });

      test('go on when it was cast, when a cantrip needed no call and when a later one is cast', async () => {
        expect(await effects([cast('s1'), heal], [undefined])).toStrictEqual(['effect']);
        expect(await effects([cast('s1'), heal], ['no_slot_needed'])).toStrictEqual(['effect']);
        expect(
          await effects([cast('s1'), cast('s2'), heal], ['no_slots_left', undefined]),
        ).toStrictEqual(['effect']);
      });
    });

    test('do not strike again whoever fell to the one before, and choose again', async () => {
      const { deps, combat, requests } = setup({
        steps: [{ toolCalls: [at('a1', T2), at('a2', T2), at('a3', T1), heal] }, {}],
      });
      combat.answers.act = landed('down');
      const reply = await playGmTurn(deps, fighting(), scene);
      expect(combat.calls.map(({ method }) => method)).toStrictEqual(['act', 'act', 'effect']);
      expect(reply).toMatchObject({
        tools: [
          { id: 'a1', ok: true },
          { id: 'a2', ok: false, code: 'target_fell' },
          { id: 'a3', ok: true },
          { id: 'h1' },
        ],
      });
      expect(JSON.stringify(requests[1])).toContain(
        'your target fell to the blow before this one: choose again, as the mode of the table says',
      );
    });

    test('go on with what is no blow after a fall that no blow made', async () => {
      const hurt = { id: 'd1', name: 'apply_damage', arguments: { tokenId: T2, dice: '1d6' } };
      const { deps, combat } = setup({ steps: [{ toolCalls: [hurt, heal] }, {}] });
      combat.answers.effect = { ok: true, result: { fell: 'down' } } as never;
      await playGmTurn(deps, fighting(), scene);
      expect(combat.calls.map(({ method }) => method)).toStrictEqual(['effect', 'effect']);
    });

    test('strike again whoever still stands', async () => {
      const { deps, combat } = setup({ steps: [{ toolCalls: [attack('a1'), attack('a2')] }, {}] });
      combat.answers.act = landed();
      await playGmTurn(deps, fighting(), scene);
      expect(combat.calls).toHaveLength(2);
    });
  });

  describe('a character who lies at 0 hit points', () => {
    const foe = boardToken({ side: 'foe' });
    const fallen = boardToken({ id: T2, characterId: 'ch2', hpCurrent: 0, hpMax: 9 });
    const strike = async (tokens: BoardToken[], sparesFallen = true) => {
      const spared = { ...scene, sparesFallen };
      const played = setup({ steps: [{ toolCalls: [attack('a1')] }, {}] });
      played.combat.answers.tokens = tokens;
      await playGmTurn(
        played.deps,
        context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false } }),
        spared,
      );
      return { blows: played.combat.calls.length, read: JSON.stringify(played.requests[1]) };
    };

    test('is struck by no foe where the table spares them, and the model is told whom to turn to', async () => {
      const { blows, read } = await strike([foe, fallen]);
      expect(blows).toBe(0);
      expect(read).toContain('error target_fell');
      expect(read).toContain(
        'at this table no foe strikes a character who lies at 0 hit points: it turns to someone still standing, or robs, captures or leaves the fallen',
      );
    });

    test('is struck where the table does not spare them', async () => {
      expect((await strike([foe, fallen], false)).blows).toBe(1);
    });

    test.each([
      ['a character on their feet', [foe, { ...fallen, hpCurrent: 1 }]],
      ['a creature that is down', [foe, { ...fallen, characterId: null }]],
      ['a blow that no foe strikes', [boardToken(), fallen]],
      ['a target that is not on the board', [foe]],
      ['an attacker that is not on the board', [fallen]],
    ])('is not %s', async (_, tokens) => {
      expect((await strike(tokens)).blows).toBe(1);
    });

    test('may still be healed', async () => {
      const heal = { id: 'h1', name: 'heal', arguments: { tokenId: T2, amount: 5 } };
      const played = setup({ steps: [{ toolCalls: [heal] }, {}] });
      const reads = vi.spyOn(played.combat, 'tokens');
      await playGmTurn(played.deps, context(), { ...scene, sparesFallen: true });
      expect(played.combat.calls).toHaveLength(1);
      expect(reads).not.toHaveBeenCalled();
    });
  });

  describe('the turn of a creature that does nothing', () => {
    const idle = { narration: say('El capitán agoniza y no actúa.') };
    const captain = boardToken({ side: 'foe', label: 'Capitán', hpCurrent: 27, hpMax: 58 });
    const passing = async (
      steps: readonly Step[],
      plays = true,
      token = captain,
      earlier: readonly string[] = [],
    ) => {
      const other = boardToken({ ...captain, id: T2, label: 'Goblin' });
      const played = setup({ steps });
      played.combat.answers.tokens = [token, other];
      played.combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      const reply = await playGmTurn(
        played.deps,
        context({ combat: { combatId: 'k1', round: 1, position: 1, plays }, earlier }),
        scene,
      );
      return { reply: ok(reply), requests: played.requests, calls: played.combat.calls };
    };

    test('is asked for once more, and what it does then is what is told', async () => {
      const { reply, requests, calls } = await passing([
        idle,
        { narration: say('El capitán ruge y golpea.'), toolCalls: [attack('a1')] },
        { narration: say('El capitán ruge y golpea.') },
      ]);
      expect(JSON.stringify(requests[1])).toContain(
        '- nothing was done: Capitán has 27 hit points left, on their feet and able to fight. If the recent turns told a fall, they were wrong: tell how they get up or show they were never beaten, and call attack, force_save or move_token now',
      );
      expect(calls.filter(({ method }) => method === 'act')).toHaveLength(1);
      expect(reply.blocks).toStrictEqual(say('El capitán ruge y golpea.'));
    });

    test('is told that it is on its feet even when what it said was told already', async () => {
      const told = ['El capitán agoniza y no actúa.'];
      const { requests } = await passing([idle, idle], true, captain, told);
      expect(JSON.stringify(requests[1])).toContain('Capitán has 27 hit points left');
    });

    test('is let be when the combat is over', async () => {
      const played = setup({ steps: [idle, idle] });
      played.combat.answers.tokens = [captain];
      const combat = { combatId: 'k1', round: 1, position: 1, plays: true };
      expect(await playGmTurn(played.deps, context({ combat }), scene)).toMatchObject({ ok: true });
      expect(played.requests).toHaveLength(1);
    });

    test('names every creature that shares the turn', async () => {
      const goblin = boardToken({ ...captain, id: T2, label: 'Goblin', hpCurrent: 3 });
      const played = setup({ steps: [idle, idle] });
      played.combat.answers.tokens = [captain, goblin];
      played.combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1, T2] };
      const combat = { combatId: 'k1', round: 1, position: 1, plays: true };
      await playGmTurn(played.deps, context({ combat }), scene);
      expect(JSON.stringify(played.requests[1])).toContain(
        'Capitán has 27 hit points left, Goblin has 3 hit points left, on their feet',
      );
    });

    test('ends when it does nothing again, and is not asked for of a player', async () => {
      expect((await passing([idle, idle, idle])).requests).toHaveLength(2);
      expect((await passing([idle, idle], false)).requests).toHaveLength(1);
    });

    test.each([
      ['is down', { hpCurrent: 0 }],
      ['has surrendered', { conditions: ['surrendered'] }],
      ['cannot act', { conditions: ['incapacitated'] }],
      ['counts no hit points', { hpCurrent: null }],
    ])('is not asked for of who %s', async (_, more) => {
      expect((await passing([idle, idle], true, { ...captain, ...more })).requests).toHaveLength(1);
    });

    test('is not asked for of who has acted already', async () => {
      const acted = { narration: say('Golpea.'), toolCalls: [attack('a1')] };
      expect((await passing([acted, idle, idle])).requests).toHaveLength(2);
    });
  });

  describe('the end of a combat', () => {
    const end = (id: string): RawToolCall => ({ id, name: 'end_combat', arguments: {} });
    const foe = boardToken({ side: 'foe', visibleToParty: true, label: 'Capitán' });
    const second = boardToken({ ...foe, id: T2, label: 'Goblin' });
    const ending = async (tokens: BoardToken[], ...calls: RawToolCall[]) => {
      const played = setup({ steps: [{ toolCalls: calls }, {}] });
      played.combat.answers.tokens = tokens;
      played.combat.answers.end = { ok: true, ended: true };
      await playGmTurn(
        played.deps,
        context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false } }),
        scene,
      );
      return { ends: played.combat.calls.length, read: JSON.stringify(played.requests[1]) };
    };

    test('is stopped once with foes on their feet, naming them, and goes on when asked again', async () => {
      const { ends, read } = await ending([foe, second, boardToken({ id: HIDDEN_FOE })], end('e1'));
      expect(ends).toBe(0);
      expect(read).toContain('error foes_standing');
      expect(read).toContain(
        'Capitán, Goblin still on their feet, not fallen nor surrendered, whatever was told: go on with the fight. Only if it is over by words, or because one side leaves, call it again',
      );
      expect((await ending([foe], end('e1'), end('e2'))).ends).toBe(1);
    });

    test('is not stopped when no foe is left standing', async () => {
      const surrendered = { ...foe, conditions: ['surrendered'] };
      expect((await ending([surrendered], end('e1'))).ends).toBe(1);
      expect((await ending([], end('e1'))).ends).toBe(1);
    });
  });

  describe('healing with dice', () => {
    const heal = (id: string, more: object = { dice: '2d8' }) => ({
      id,
      name: 'heal',
      arguments: { tokenId: T2, ...more },
    });
    const casting: RawToolCall = {
      id: 'c1',
      name: 'cast_spell',
      arguments: { characterId: 'c1', spellId: 'cure-wounds' },
    };
    const healed = async (toolCalls: RawToolCall[], spell = true) => {
      const award: GiveAward = async (_context, call) =>
        spell ? succeed(call, { what: 'Curar heridas' }) : fail(call, 'no_slot');
      const { deps, combat, requests } = setup({ steps: [{ toolCalls }, {}] });
      combat.answers.effect = { ok: true, result: { healed: 5 } };
      await playGmTurn({ ...deps, award }, context(), scene);
      return {
        times: combat.calls.filter(({ method }) => method === 'effect').length,
        read: JSON.stringify(requests[1]),
      };
    };

    test('is stopped once when no spell was cast, for its slot may be left unspent', async () => {
      const once = await healed([heal('h1')]);
      expect(once.times).toBe(0);
      expect(once.read).toContain('error maybe_uncast {} (no spell has been cast');
      expect((await healed([heal('h1'), heal('h2')])).times).toBe(1);
      expect((await healed([casting, heal('h1')], false)).times).toBe(0);
    });

    test('goes on after a spell, or when what it gives back is fixed', async () => {
      expect((await healed([casting, heal('h1')])).times).toBe(1);
      expect((await healed([heal('h1', { amount: 5 })])).times).toBe(1);
    });
  });

  describe('damage that nobody rolled', () => {
    const hurt = (tokenId: string, more = {}) => ({
      id: `d${tokenId}`,
      name: 'apply_damage',
      arguments: { tokenId, amount: 13, ...more },
    });
    const inCombat = () =>
      context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false } });
    const applied = async (steps: Parameters<typeof setup>[0], table = inCombat()) => {
      const played = setup(steps);
      await playGmTurn(played.deps, table, scene);
      return {
        amounts: played.combat.calls.map(({ args }) => (args[2] as { kind: string }).kind),
        read: JSON.stringify(played.requests[1]),
      };
    };

    test('is stopped once for each token, for it may be a blow already taken', async () => {
      const once = await applied({ steps: [{ toolCalls: [hurt(T1), hurt(T2)] }, {}] });
      expect(once.amounts).toStrictEqual([]);
      expect(once.read).toContain('error maybe_taken');
      expect(once.read).toContain(
        'nobody rolled this damage in this turn. If a blow or a saving throw already told dealt it, it is off the hit points: do not apply it.',
      );
      const again = await applied({
        steps: [{ toolCalls: [hurt(T1)] }, { toolCalls: [hurt(T1)] }, {}],
      });
      expect(again.amounts).toStrictEqual(['damage']);
    });

    test('is taken at once out of a combat', async () => {
      const { amounts } = await applied({ steps: [{ toolCalls: [hurt(T1)] }, {}] }, context());
      expect(amounts).toStrictEqual(['damage']);
    });

    test('is not what follows a roll of this turn, but is what follows one that failed', async () => {
      const roll = {
        id: 'r1',
        name: 'creature_roll',
        arguments: { tokenId: T2, dice: '2d6', reason: 'Fuego' },
      };
      const played = setup({ steps: [{ toolCalls: [roll, hurt(T1)] }, {}] });
      played.combat.answers.effect = { ok: true, result: {} };
      await playGmTurn(played.deps, inCombat(), scene);
      expect(played.combat.calls).toHaveLength(2);
      const failed = setup({ steps: [{ toolCalls: [roll, hurt(T1)] }, {}] });
      failed.combat.answers.effect = { ok: false, error: 'invalid_target' };
      await playGmTurn(failed.deps, inCombat(), scene);
      expect(failed.combat.calls).toHaveLength(1);
    });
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

  test('leave the blow that starts a combat for the turn of who strikes it', async () => {
    const roll = { characterId: T1, dice: '1d20+4', reason: 'Ataque' };
    const rolls = { id: 'r1', name: 'request_roll', arguments: roll };
    const start = { id: 's1', name: 'start_combat', arguments: { tokenIds: [T1, T2] } };
    const hurt = { id: 'd1', name: 'apply_damage', arguments: { tokenId: T2, amount: 5 } };
    const heal = { id: 'h1', name: 'heal', arguments: { tokenId: T2, amount: 5 } };
    const begun = setup({
      steps: [{ toolCalls: [rolls, start] }, { toolCalls: [rolls, hurt, heal] }, {}],
    });
    begun.combat.answers.start = { ok: true, combatId: 'k1' };
    const reply = await playGmTurn(begun.deps, context(), scene);
    expect(
      ok(reply).tools.map((tool) => [tool.id, 'code' in tool ? tool.code : undefined]),
    ).toStrictEqual([
      ['r1', undefined],
      ['s1', undefined],
      ['r1', 'combat_began'],
      ['d1', 'combat_began'],
      ['h1', 'unavailable'],
    ]);
    expect(JSON.stringify(begun.requests[2])).toContain(
      'the combat has just begun and initiative says who acts first: the blow that started it is made in the turn of who strikes it. Roll nothing now: tell how the fight breaks out, and no result of any blow',
    );
    const refused = setup({ steps: [{ toolCalls: [start, hurt] }, {}] });
    await playGmTurn(refused.deps, context(), scene);
    expect(refused.combat.calls.map(({ method }) => method)).toStrictEqual(['start', 'effect']);
  });

  test('let no character roll in the turn of a creature', async () => {
    const roll = { characterId: T1, dice: '1d20+4', reason: 'Ataque' };
    const steps = [{ toolCalls: [{ id: 'r1', name: 'request_roll', arguments: roll }] }, {}];
    const { deps, requests } = setup({ steps });
    const reply = await playGmTurn(
      deps,
      context({ combat: { combatId: 'k1', round: 1, position: 1, plays: true } }),
      scene,
    );
    expect(reply).toMatchObject({ tools: [{ id: 'r1', ok: false, code: 'not_your_turn' }] });
    expect(JSON.stringify(requests[1])).toContain(
      'no character rolls in the turn of a creature: it strikes with attack and asks for saving throws with force_save',
    );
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
});
