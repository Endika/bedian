import { describe, expect, test } from 'vitest';
import { COMPANION_COMBAT_TOOLS, COMPANION_TOOLS } from '../../../src/application/ai/gmTools';
import { spokeEvents, validateNarration } from '../../../src/application/ai/narration';
import { validateToolCall } from '../../../src/application/ai/validateToolCall';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import { createBedrockGameMaster } from '../../../src/infrastructure/ai/bedrockGameMaster';
import type { BudgetLimits } from '../../../src/server/ai/budget';
import type { CompanionScene } from '../../../src/server/ai/companionPorts';
import {
  type CompanionTurnContext,
  type CompanionTurnPlayDeps,
  type CompanionTurnReply,
  DEFAULT_COMPANION_LIMITS,
  playCompanionTurn,
} from '../../../src/server/ai/companionTurnHandler';
import type {
  ContextBlock,
  GameMasterAnswer,
  GameMasterPort,
  RawToolCall,
  TurnLimits,
} from '../../../src/server/ai/gmPorts';
import type { NewAiCall, SpendReserver } from '../../../src/server/ai/ports';
import { createMoveHandler } from '../../../src/server/board/moveHandler';
import { createPatchHandler } from '../../../src/server/board/patchHandler';
import { createRollHandler } from '../../../src/server/dice/rollHandler';
import { createFakeAiCombat } from '../../fakes/fakeAiCombat';
import { createFakeRollStore } from '../../fakes/fakeRollStore';
import { createFakeSearch } from '../../fakes/fakeSearch';
import { createFakeSpendReserver } from '../../fakes/fakeSpendReserver';
import { noTravel } from '../../fakes/fakeTravel';
import { noGift } from '../../fakes/noGift';
import { noRest } from '../../fakes/noRest';
import { noRollEvents } from '../../fakes/rollEvents';
import { sequenceRng } from '../../fakes/sequenceRng';
import { board, T1, T2, table } from '../board/boardFixtures';

const CAMPAIGN = board().campaignId;
const BOARD = board().id;
const GM = 'gm';
const CHARACTER = 'ch1';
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
  | { narration?: unknown; read?: string; toolCalls?: RawToolCall[]; advanceMs?: number }
  | { error: 'unavailable' | 'out_of_budget' | 'invalid_reply' | 'timeout' };

type Options = {
  steps?: readonly Step[] | ((index: number) => Step);
  limits?: Partial<TurnLimits>;
  budget?: BudgetLimits;
  spentToday?: number;
  gmEverywhere?: boolean;
  gm?: GameMasterPort<unknown>;
};

const move = (id: string, tokenId: string, x: number, y: number): RawToolCall => ({
  id,
  name: 'move_token',
  arguments: { tokenId, x, y },
});

const rollCall = (id: string, characterId = CHARACTER): RawToolCall => ({
  id,
  name: 'request_roll',
  arguments: { characterId, dice: '1d20+5>=15', reason: 'Stealth check' },
});

const speech = (speakerId: string, text = 'Hi') => [{ kind: 'speech', speakerId, text }];

function setup(options: Options = {}) {
  const boards = table();
  const rolls = createFakeRollStore();
  rolls.addMember(CAMPAIGN, GM, 'gm');
  let time = Date.parse('2026-12-14T10:00:00.000Z');
  const requests: {
    role: string;
    context: readonly ContextBlock[];
    tools: readonly unknown[];
  }[] = [];
  const inserted: NewAiCall[] = [];
  const queries: { userId: string | null }[] = [];
  const logs: string[] = [];
  const steps = options.steps ?? [];
  const stepAt = (index: number): Step =>
    typeof steps === 'function'
      ? steps(index)
      : (steps[index] ?? { narration: speech(T1, 'Done.') });

  const base = createFakeSpendReserver({
    dailySpent: options.spentToday ?? 0,
    monthlySpent: options.spentToday ?? 0,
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
  const scene: CompanionScene = {
    blocks: [{ kind: 'scene', content: 'S', cacheable: false }],
    tokenId: T1,
    characterId: CHARACTER,
  };
  const combat = createFakeAiCombat();
  const deps: CompanionTurnPlayDeps<(typeof COMPANION_TOOLS)[number]> = {
    gm: options.gm ?? {
      async takeTurn(request): Promise<GameMasterAnswer> {
        requests.push(request);
        const step = stepAt(requests.length - 1);
        time += 'advanceMs' in step ? (step.advanceMs ?? 0) : 0;
        if ('error' in step) return { ok: false, error: step.error };
        return {
          ok: true,
          turn: {
            narration: step.narration ?? [],
            ...('read' in step && step.read !== undefined ? { read: step.read } : {}),
            toolCalls: step.toolCalls ?? [],
            usage: USAGE,
          },
        };
      },
    },
    tools: COMPANION_TOOLS,
    combatTools: COMPANION_COMBAT_TOOLS,
    validateNarration,
    spokeEvents,
    validateToolCall,
    boards,
    roles: options.gmEverywhere ? { roleOf: async () => 'gm' as const } : boards,
    reserver,
    clock: { now: () => new Date(time) },
    budget: options.budget ?? {
      dailyPerPersonMicrousd: 1_000_000,
      monthlyTotalMicrousd: 5_000_000,
    },
    limits: { ...DEFAULT_COMPANION_LIMITS, estimateMicrousd: 100, ...options.limits },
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
      rng: sequenceRng([14, 123456, 14, 123456, 14, 123456]),
      sha256: webCryptoSha256,
      newId: () => 'e0000000-0000-4000-8000-000000000002',
    }),
    travel: noTravel,
    rest: noRest,
    giveHomebrew: noGift,
    award: noGift,
    combat,
    sha256: webCryptoSha256,
    movementFor: () => srdMovement,
    newId: () => 'e0000000-0000-4000-8000-000000000001',
  };
  const handler = (extra: Partial<CompanionTurnContext> = {}) =>
    playCompanionTurn(
      deps,
      { userId: GM, campaignId: CAMPAIGN, boardId: BOARD, limits: deps.limits, ...extra },
      scene,
    );
  return { deps, combat, handler, boards, rolls, requests, inserted, queries, logs };
}

const ok = (reply: CompanionTurnReply) => {
  if (!reply.ok) throw new Error(`expected an answer, got ${reply.error}`);
  return reply;
};

describe('a turn of a companion', () => {
  test('moves its own token, rolls for its own character and speaks as itself', async () => {
    const { handler, boards, rolls, requests, inserted } = setup({
      steps: [
        { toolCalls: [move('m', T1, 2, 1), rollCall('r')], narration: speech(T1, 'Careful!') },
        { narration: speech(T1, 'Made it.') },
      ],
    });
    const reply = await handler();
    expect(reply).toStrictEqual({
      ok: true,
      actor: 'ia',
      steps: 2,
      stop: 'done',
      blocks: [{ kind: 'speech', speakerId: T1, text: 'Made it.' }],
      spoke: [{ type: 'Spoke', speakerId: T1, text: 'Made it.' }],
      tools: [
        { id: 'm', name: 'move_token', ok: true, data: { version: 8, cost: 5 } },
        {
          id: 'r',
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
    expect(boards.board.tokens.find((token) => token.id === T1)).toMatchObject({ x: 2, y: 1 });
    expect(rolls.rows).toHaveLength(1);
    expect(requests[0]?.context).toStrictEqual([{ kind: 'scene', content: 'S', cacheable: false }]);
    expect(requests[0]?.tools).toBe(COMPANION_TOOLS);
    expect(inserted.map((call) => call.role)).toStrictEqual(['companion', 'companion']);
  });
});

describe('what a companion may not do', () => {
  test('moving another token is refused to the model, not run, and reported by its code', async () => {
    const { handler, boards, requests } = setup({
      steps: [{ toolCalls: [move('bad', T2, 5, 6)] }, { narration: [] }],
    });
    const reply = ok(await handler());
    expect(reply.tools).toStrictEqual([
      { id: 'bad', name: 'move_token', ok: false, code: 'not_own_token', data: {} },
    ]);
    expect(boards.moves).toHaveLength(0);
    expect(requests[1]?.context.at(-1)?.content).toContain(
      '- bad move_token: error not_own_token {} (you may only move your own token)',
    );
  });

  test('rolling for another character is refused and no roll is made', async () => {
    const { handler, rolls } = setup({
      steps: [{ toolCalls: [rollCall('bad', 'ch2')] }, { narration: [] }],
    });
    const reply = ok(await handler());
    expect(reply.tools).toStrictEqual([
      { id: 'bad', name: 'request_roll', ok: false, code: 'not_own_character', data: {} },
    ]);
    expect(rolls.rows).toHaveLength(0);
  });

  test('a tool of the game master is not in its catalogue', async () => {
    const { handler } = setup({
      steps: [
        { toolCalls: [{ id: 'h', name: 'heal', arguments: { tokenId: T1, amount: 3 } }] },
        { narration: [] },
      ],
    });
    expect(ok(await handler()).tools).toStrictEqual([
      { id: 'h', name: null, ok: false, code: 'invalid_call', data: {} },
    ]);
  });

  test('speaking as another token is dropped and the model is told', async () => {
    const { handler, requests } = setup({
      steps: [{ narration: speech(T2) }, { narration: speech(T1, 'Fine.') }],
      limits: { maxSteps: 2 },
    });
    const reply = ok(await handler());
    expect(reply.blocks).toStrictEqual([{ kind: 'speech', speakerId: T1, text: 'Fine.' }]);
    expect(requests[1]?.context.at(-1)?.content).toContain(
      '- narration refused: block 0: speaker is not in the scene',
    );
  });

  test('says so, in the log and in the reply, when every answer was refused, with no text of the model', async () => {
    const { handler, logs } = setup({
      steps: [{ narration: speech(T2, 'secret words') }, { narration: speech(T2, 'more') }],
      limits: { maxSteps: 2 },
    });
    const reply = ok(await handler());
    expect(reply).toMatchObject({ blocks: [], refused: true, steps: 2 });
    expect(logs).toStrictEqual([
      'narration_refused: block 0: speaker is not in the scene',
      'narration_refused: block 0: speaker is not in the scene',
    ]);
  });

  test('does not call a turn refused when the model chose to say nothing', async () => {
    const { handler, logs } = setup({ steps: [{ narration: [] }] });
    const reply = ok(await handler());
    expect(reply).toMatchObject({ blocks: [] });
    expect('refused' in reply).toBe(false);
    expect(logs).toStrictEqual([]);
  });

  test('is a companion to the model, which reads its text as a companion does', async () => {
    const { handler, requests } = setup({ steps: [{ narration: [] }] });
    await handler();
    expect(requests[0]?.role).toBe('companion');
  });

  test('logs how the text was read, and nothing when the adapter read none', async () => {
    const { handler, logs } = setup({
      steps: [{ narration: [], read: 'fence', toolCalls: [rollCall('r')] }, { narration: [] }],
      limits: { maxSteps: 2 },
    });
    await handler();
    expect(logs).toStrictEqual(['narration_read: fence']);
  });

  test.each([
    ['leaves the speaker out', { kind: 'speech', text: 'Hola.' }],
    ['gives the character id', { kind: 'speech', speakerId: CHARACTER, text: 'Hola.' }],
  ])('speaks in its own voice when the model %s', async (_name, block) => {
    const { handler } = setup({ steps: [{ narration: [block] }] });
    expect(ok(await handler()).blocks).toStrictEqual([
      { kind: 'speech', speakerId: T1, text: 'Hola.' },
    ]);
  });

  test('keeps only what it says when it narrates and speaks, and logs what it dropped', async () => {
    const { handler, logs } = setup({
      steps: [
        {
          narration: [
            { kind: 'narration', text: 'Thora kneels by the lock.' },
            { kind: 'speech', speakerId: T1, text: 'Give me a moment.' },
          ],
        },
      ],
    });
    expect(ok(await handler()).blocks).toStrictEqual([
      { kind: 'speech', speakerId: T1, text: 'Give me a moment.' },
    ]);
    expect(logs).toStrictEqual(['narration_surplus_dropped']);
  });

  test('keeps its action when it says nothing', async () => {
    const { handler, logs } = setup({
      steps: [{ narration: [{ kind: 'narration', text: 'Thora kneels by the lock.' }] }],
    });
    expect(ok(await handler()).blocks).toStrictEqual([
      { kind: 'narration', text: 'Thora kneels by the lock.' },
    ]);
    expect(logs).toStrictEqual([]);
  });

  test('may pass with an empty list and says nothing', async () => {
    const { handler } = setup({ steps: [{ narration: [] }] });
    expect(ok(await handler())).toMatchObject({ stop: 'done', blocks: [], spoke: [] });
  });

  test('drops a narration that repeats what the table read lately and logs it', async () => {
    const { deps, logs } = setup({
      steps: [
        {
          narration: [
            { kind: 'narration', text: 'Thora kneels by the old iron lock and listens closely.' },
          ],
        },
      ],
    });
    const reply = ok(
      await playCompanionTurn(
        deps,
        {
          userId: GM,
          campaignId: CAMPAIGN,
          boardId: BOARD,
          limits: deps.limits,
          earlier: ['Thora kneels by the old iron lock, and listens very closely.'],
        },
        { blocks: [], tokenId: T1, characterId: CHARACTER },
      ),
    );
    expect(reply.blocks).toStrictEqual([]);
    expect(logs).toStrictEqual(['narration_repeat_dropped']);
  });
});

describe('a companion answering through Bedrock', () => {
  const converse = (content: unknown[]) =>
    Response.json({
      output: { message: { role: 'assistant', content } },
      usage: { inputTokens: 1000, outputTokens: 150 },
    });

  test('reads Spanish words before a tool call and a fenced list after it, and nothing is refused', async () => {
    const answers = [
      converse([
        { text: 'Me acerco a Bruna con el ceño fruncido.' },
        { toolUse: { toolUseId: 'm1', name: 'move_token', input: { tokenId: T1, x: 2, y: 1 } } },
      ]),
      converse([
        {
          text: `\`\`\`json\n[{"kind":"speech","speakerId":"${T1}","text":"Ya os lo dije.\\tNo me hagáis caso."}]\n\`\`\``,
        },
      ]),
    ];
    const gm = createBedrockGameMaster(
      {
        region: 'eu-west-1',
        accessKeyId: 'A',
        secretAccessKey: 'S',
        modelId: HAIKU,
        model: HAIKU,
        maxOutputTokens: 512,
        timeoutMs: 1000,
      },
      async () => answers.shift() as Response,
      () => new Date(0),
    );
    const { handler, logs } = setup({ gm, limits: { maxSteps: 2 } });
    const reply = ok(await handler());
    expect(reply).toMatchObject({ steps: 2, stop: 'done' });
    expect('refused' in reply).toBe(false);
    expect(reply.blocks).toStrictEqual([
      { kind: 'speech', speakerId: T1, text: 'Ya os lo dije. No me hagáis caso.' },
    ]);
    expect(reply.tools).toMatchObject([{ id: 'm1', name: 'move_token', ok: true }]);
    expect(logs).toStrictEqual([
      'narration_read: prose',
      'narration_read: fence',
      'narration_surplus_dropped',
    ]);
  });
});

describe('the limits of a companion', () => {
  test('by default two steps, two calls an answer, half a minute and a fortieth of a dollar', () => {
    expect(DEFAULT_COMPANION_LIMITS).toStrictEqual({
      maxSteps: 2,
      maxCallsPerStep: 2,
      timeBudgetMs: 30_000,
      estimateMicrousd: 25_000,
    });
  });

  test('stops after exactly the maximum steps', async () => {
    const { handler, requests } = setup({
      limits: { maxSteps: 2 },
      steps: () => ({ toolCalls: [rollCall('r')] }),
    });
    expect(ok(await handler())).toMatchObject({ steps: 2, stop: 'max_steps' });
    expect(requests).toHaveLength(2);
  });

  test('runs exactly as many calls as the limit allows and refuses the next', async () => {
    const { handler, boards } = setup({
      limits: { maxCallsPerStep: 1, maxSteps: 1 },
      steps: [{ toolCalls: [move('a', T1, 2, 1), move('b', T1, 3, 1)] }],
    });
    const reply = ok(await handler());
    expect(reply.tools[1]).toStrictEqual({
      id: 'b',
      name: null,
      ok: false,
      code: 'too_many_calls',
      data: {},
    });
    expect(boards.moves).toHaveLength(1);
  });

  test('no new step starts once the time budget is spent, to the millisecond', async () => {
    const { handler, requests } = setup({
      limits: { maxSteps: 10, timeBudgetMs: 1000 },
      steps: () => ({ toolCalls: [rollCall('r')], advanceMs: 500 }),
    });
    expect(ok(await handler())).toMatchObject({ steps: 2, stop: 'time_budget' });
    expect(requests).toHaveLength(2);
  });
});

describe('the spend of a companion', () => {
  test('is checked before the call, as the caller, and out_of_budget calls no one', async () => {
    const { handler, requests, inserted, queries } = setup({
      budget: { dailyPerPersonMicrousd: 1000, monthlyTotalMicrousd: 5000 },
      spentToday: 901,
    });
    expect(await handler()).toStrictEqual({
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
    });
    expect(ok(await handler()).stop).toBe('done');
    expect(requests).toHaveLength(1);
  });

  test('every call is recorded with the role companion and the campaign', async () => {
    const { handler, inserted } = setup({ steps: [{ narration: speech(T1) }] });
    await handler();
    expect(inserted).toStrictEqual([
      {
        userId: GM,
        campaignId: CAMPAIGN,
        role: 'companion',
        model: HAIKU,
        inputTokens: 1000,
        outputTokens: 100,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        costMicrousd: HAIKU_COST,
        durationMs: 0,
      },
    ]);
  });
});

describe('when the model cannot answer', () => {
  test('in the first step the error is the error of the turn', async () => {
    const { handler } = setup({ steps: [{ error: 'timeout' }] });
    expect(await handler()).toStrictEqual({ ok: false, error: 'timeout' });
  });
});

describe('the companion turn without the check of the request', () => {
  const scene: CompanionScene = {
    blocks: [{ kind: 'scene', content: 'S', cacheable: false }],
    tokenId: T1,
    characterId: CHARACTER,
  };
  const context = (extra: object = {}) => ({
    userId: 'someone-else',
    campaignId: CAMPAIGN,
    boardId: BOARD,
    limits: { ...DEFAULT_COMPANION_LIMITS, estimateMicrousd: 100 },
    ...extra,
  });

  test('plays as the person of the context, with the companion catalogue, with the scene given', async () => {
    const { deps, requests, queries } = setup({
      steps: [{ narration: speech(T1, 'Hi.') }],
    });
    const reply = await playCompanionTurn(deps, context(), scene);
    expect(reply).toMatchObject({ ok: true, actor: 'ia', steps: 1, stop: 'done' });
    expect(queries).toStrictEqual([{ userId: 'someone-else' }]);
    expect(requests[0]?.role).toBe('companion');
    expect(requests[0]?.context).toStrictEqual(scene.blocks);
  });

  test('speaks in its own voice when the model gives the character id', async () => {
    const { deps } = setup({ steps: [{ narration: speech(CHARACTER, 'Not me.') }] });
    const reply = ok(await playCompanionTurn(deps, context(), scene));
    expect(reply.blocks).toStrictEqual([{ kind: 'speech', speakerId: T1, text: 'Not me.' }]);
  });

  test('refuses the calls that are not its own', async () => {
    const { deps, boards } = setup({
      gmEverywhere: true,
      steps: [{ toolCalls: [move('m', T2, 2, 1)] }, { narration: speech(T1, 'Done.') }],
    });
    const reply = ok(await playCompanionTurn(deps, context(), scene));
    expect(reply.tools[0]).toMatchObject({ id: 'm', ok: false });
    expect(boards.moves).toHaveLength(0);
  });

  test('reads who its calls were about, by the names of the scene', async () => {
    const { deps, requests } = setup({
      steps: [{ toolCalls: [move('m', T1, 2, 1)] }, { narration: speech(T1, 'Done.') }],
    });
    await playCompanionTurn(deps, context(), { ...scene, names: { [T1]: 'Aldara' } });
    expect(requests[1]?.context.at(-1)?.content).toContain(
      '- m move_token (tokenId is "Aldara"): ',
    );
  });

  test('stays within the limits of the context, not those of the deps', async () => {
    const { deps, requests } = setup({
      limits: { maxSteps: 5 },
      steps: (index) => ({
        narration: speech(T1, `S${index}`),
        toolCalls: [rollCall(`r${index}`)],
      }),
    });
    const reply = await playCompanionTurn(
      deps,
      context({ limits: { ...deps.limits, maxSteps: 1 } }),
      scene,
    );
    expect(reply).toMatchObject({ steps: 1, stop: 'max_steps' });
    expect(requests).toHaveLength(1);
  });
});

describe('a turn of a companion in a combat', () => {
  const IN_TURN = { combatId: 'k1', round: 1, position: 2 };
  const attack = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    name: 'attack',
    arguments: { tokenId: T1, targetId: T2, weaponId: 'longsword', ...extra },
  });

  test('is offered the tools of a combat, and the others when there is none', async () => {
    const outside = setup({ steps: [{ narration: [] }] });
    await outside.handler();
    expect(outside.requests[0]?.tools).toBe(COMPANION_TOOLS);
    const inside = setup({ steps: [{ narration: [] }] });
    await inside.handler({ combat: IN_TURN });
    expect(inside.requests[0]?.tools).toBe(COMPANION_COMBAT_TOOLS);
  });

  test('attacks with its own token in its turn, under the keys of the step', async () => {
    const { handler, combat } = setup({
      steps: [{ toolCalls: [attack('a1')] }, { narration: [] }],
    });
    combat.answers.turn = { ...IN_TURN, tokenIds: [T1] };
    combat.answers.act = { ok: true, round: 1, position: 2 };
    const reply = ok(await handler({ combat: IN_TURN, stepKey: 'step-4' }));
    expect(reply.tools).toStrictEqual([
      { id: 'a1', name: 'attack', ok: true, data: { round: 1, position: 2 } },
    ]);
    expect(combat.calls.map(({ method, args }) => [method, args[1]])).toStrictEqual([
      ['turn', undefined],
      ['act', 'step-4:1:0'],
    ]);
  });

  test('is refused another creature, a made-up attack, and the turn of another', async () => {
    const { handler, combat } = setup({
      steps: [
        {
          toolCalls: [
            attack('other', { tokenId: T2 }),
            {
              id: 'custom',
              name: 'attack',
              arguments: { tokenId: T1, targetId: T2, bonus: 9, damage: '9' },
            },
          ],
        },
        { toolCalls: [attack('late')] },
        { narration: [] },
      ],
    });
    combat.answers.turn = { ...IN_TURN, position: 3, tokenIds: [T1] };
    const reply = ok(await handler({ combat: IN_TURN }));
    expect(
      reply.tools.map(({ id, ok: done, ...rest }) => [id, done, 'code' in rest && rest.code]),
    ).toStrictEqual([
      ['other', false, 'not_own_token'],
      ['custom', false, 'invalid_call'],
      ['late', false, 'turn_moved'],
    ]);
    expect(combat.calls.map(({ method }) => method)).not.toContain('act');
  });

  test('may not attack when there is no combat, even if the catalogue offered it', async () => {
    const { handler, deps, combat } = setup({
      steps: [{ toolCalls: [attack('a1')] }, { narration: [] }],
    });
    deps.tools = COMPANION_COMBAT_TOOLS;
    expect(ok(await handler()).tools).toMatchObject([
      { id: 'a1', ok: false, code: 'not_a_companion_tool' },
    ]);
    expect(combat.calls).toStrictEqual([]);
  });

  test('may not attack when there is no combat, even if the call is made', async () => {
    const { handler } = setup({ steps: [{ toolCalls: [attack('a1')] }, { narration: [] }] });
    expect(ok(await handler()).tools).toMatchObject([
      { id: 'a1', ok: false, code: 'invalid_call' },
    ]);
  });
});
