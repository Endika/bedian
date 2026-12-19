import { describe, expect, test } from 'vitest';
import { GM_COMBAT_TOOLS, GM_TOOLS, validateToolCall } from '../../../src/application/ai/gmTools';
import { spokeEvents, validateNarration } from '../../../src/application/ai/narration';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import type { CompanionScene } from '../../../src/server/ai/companionPorts';
import { DEFAULT_COMPANION_LIMITS } from '../../../src/server/ai/companionTurnHandler';
import type {
  AiErrorCode,
  GameMasterAnswer,
  GmScene,
  RawToolCall,
} from '../../../src/server/ai/gmPorts';
import { DEFAULT_TURN_LIMITS } from '../../../src/server/ai/gmTurnHandler';
import type { NewAiCall } from '../../../src/server/ai/ports';
import { createMoveHandler } from '../../../src/server/board/moveHandler';
import { createPatchHandler } from '../../../src/server/board/patchHandler';
import { createRollHandler } from '../../../src/server/dice/rollHandler';
import {
  type AdvanceDeps,
  type AdvanceReply,
  createAdvanceHandler,
  nextOf,
} from '../../../src/server/turn/advanceHandler';
import type { StepActor, TurnClaim, TurnPosition } from '../../../src/server/turn/turnPorts';
import { createFakeAiCombat } from '../../fakes/fakeAiCombat';
import { createFakeProposalStore } from '../../fakes/fakeProposalStore';
import { createFakeRollStore } from '../../fakes/fakeRollStore';
import { createFakeSpendReserver } from '../../fakes/fakeSpendReserver';
import { noTravel } from '../../fakes/fakeTravel';
import { createFakeRoundLog, createFakeTurnStore } from '../../fakes/fakeTurnStore';
import { noRollEvents } from '../../fakes/rollEvents';
import { sequenceRng } from '../../fakes/sequenceRng';
import { board, T1, T2, table } from '../board/boardFixtures';

const CAMPAIGN = board().campaignId;
const OWNER = 'gm';
const SEAT = 'd0000000-0000-4000-8000-000000000001';
const LEASE = 'e0000000-0000-4000-8000-0000000000aa';
const LAST_LINE = 'Abro la puerta de hierro con mucho cuidado, escuchando las ratas.';
const NOW = Date.parse('2026-12-17T10:00:00.000Z');
const HAIKU = 'eu.anthropic.claude-haiku-4-5-20251001-v1:0';
const USAGE = {
  inputTokens: 1000,
  outputTokens: 100,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  model: HAIKU,
};

const gmClaim = (gmMode: 'ia' | 'copiloto' = 'ia'): TurnClaim => ({
  step: 'gm',
  round: 3,
  leaseId: LEASE,
  attempt: 1,
  ownerId: OWNER,
  gmMode,
  answeringUpto: 17,
});
const companionClaim: TurnClaim = {
  step: 'companion',
  round: 3,
  leaseId: LEASE,
  attempt: 1,
  ownerId: OWNER,
  gmMode: 'ia',
  seatId: SEAT,
};

const position = (over: Partial<TurnPosition> = {}): TurnPosition => ({
  phase: 'companions',
  gmStep: null,
  retryAt: 0,
  busy: false,
  ...over,
});
const players = position({ phase: 'players' });

type Step = { narration?: unknown; toolCalls?: RawToolCall[] } | { error: AiErrorCode };

type Options = {
  claim?: TurnClaim | null;
  position?: TurnPosition | null;
  after?: TurnPosition | null;
  steps?: readonly Step[];
  board?: string | null;
  companion?: string | null;
  gmScene?: GmScene | null;
  companionScene?: CompanionScene | null;
  spent?: number;
  sceneThrows?: boolean;
  boardGone?: boolean;
  modelConfigured?: boolean;
};

const say = (text: string) => [{ kind: 'narration', text }];
const voice = (speakerId: string, text: string) => [{ kind: 'speech', speakerId, text }];
const rollCall: RawToolCall = {
  id: 'r1',
  name: 'request_roll',
  arguments: { characterId: 'ch1', dice: '1d20+5>=15', reason: 'Stealth check' },
};

function setup(options: Options = {}) {
  const boards = table();
  const rolls = createFakeRollStore();
  rolls.addMember(CAMPAIGN, OWNER, 'gm');
  const turns = createFakeTurnStore({
    claim: options.claim === undefined ? gmClaim() : options.claim,
    position: options.position === undefined ? players : options.position,
    ...(options.after === undefined ? {} : { after: options.after }),
    ...(options.board === undefined ? {} : { board: options.board }),
    ...(options.companion === undefined ? {} : { companion: options.companion }),
  });
  const roundLog = createFakeRoundLog([{ author: 'Ana', text: LAST_LINE }]);
  const requests: unknown[] = [];
  const settled: NewAiCall[] = [];
  const reserved: (string | null)[] = [];
  const gmLoads: unknown[] = [];
  const companionLoads: unknown[] = [];
  const actors: StepActor[] = [];
  const logs: string[] = [];
  const steps = options.steps ?? [];
  const spend = createFakeSpendReserver({
    dailySpent: options.spent ?? 0,
    monthlySpent: options.spent ?? 0,
  });
  const gmScene: GmScene | null =
    options.gmScene === undefined
      ? {
          blocks: [{ kind: 'scene', content: 'S', cacheable: false }],
          speakerIds: [T1, T2],
          gmMode: 'ia',
        }
      : options.gmScene;
  const companionScene: CompanionScene | null =
    options.companionScene === undefined
      ? {
          blocks: [{ kind: 'scene', content: 'C', cacheable: false }],
          tokenId: T1,
          characterId: 'ch1',
        }
      : options.companionScene;
  const common = {
    gm: {
      async takeTurn(request: unknown): Promise<GameMasterAnswer> {
        requests.push(request);
        const step = steps[requests.length - 1] ?? { narration: say('Fin.') };
        if ('error' in step) return { ok: false, error: step.error };
        return {
          ok: true,
          turn: { narration: step.narration ?? [], toolCalls: step.toolCalls ?? [], usage: USAGE },
        };
      },
    },
    tools: GM_TOOLS,
    validateNarration,
    spokeEvents,
    validateToolCall,
    boards,
    roles: boards,
    reserver: {
      async reserve(request: Parameters<typeof spend.reserve>[0]) {
        reserved.push(request.userId);
        return spend.reserve(request);
      },
      settle: spend.settle,
    },
    clock: { now: () => new Date(NOW) },
    budget: { dailyPerPersonMicrousd: 1_000_000, monthlyTotalMicrousd: 5_000_000 },
    log: (code: string) => logs.push(code),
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
      rng: sequenceRng([14, 123456, 14, 123456]),
      sha256: webCryptoSha256,
      newId: () => 'e0000000-0000-4000-8000-000000000002',
    }),
    travel: noTravel,
    combat: createFakeAiCombat(),
    combatTools: GM_COMBAT_TOOLS,
    movementFor: () => srdMovement,
    newId: () => 'e0000000-0000-4000-8000-000000000001',
  };
  const scenes = {
    async load(request: unknown) {
      gmLoads.push(request);
      if (options.sceneThrows) throw new Error('the scene is unreadable');
      return gmScene;
    },
  };
  const proposals = createFakeProposalStore();
  const deps: AdvanceDeps<(typeof GM_TOOLS)[number]> = {
    roles: boards,
    turns,
    roundLog,
    scenes,
    companions: {
      async load(request) {
        companionLoads.push(request);
        return companionScene;
      },
    },
    boards: options.boardGone ? { ...boards, load: async () => null } : boards,
    gm(actor) {
      actors.push(actor);
      return {
        ...common,
        scenes,
        proposals,
        limits: { ...DEFAULT_TURN_LIMITS, estimateMicrousd: 100 },
      };
    },
    companion(actor) {
      actors.push(actor);
      return { ...common, limits: { ...DEFAULT_COMPANION_LIMITS, estimateMicrousd: 100 } };
    },
    clock: common.clock,
    leaseSeconds: 150,
    modelConfigured: options.modelConfigured ?? true,
    log: common.log,
  };
  return {
    handler: createAdvanceHandler(deps),
    turns,
    roundLog,
    proposals,
    requests,
    settled,
    reserved,
    gmLoads,
    companionLoads,
    actors,
    logs,
  };
}

const body = { action: 'advance', campaignId: CAMPAIGN };
const ok = (reply: AdvanceReply) => {
  if (!reply.ok) throw new Error(`expected an answer, got ${reply.error}`);
  return reply;
};

describe('the request', () => {
  test('refuses a body that is not an advance before it touches the round', async () => {
    const { handler, turns } = setup();
    expect(await handler('u1', { action: 'advance' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(turns.claims).toStrictEqual([]);
  });

  test('gives a person who is not in the campaign the same not found as a missing one', async () => {
    const { handler, turns } = setup();
    expect(await handler('stranger', body)).toStrictEqual({ ok: false, error: 'not_found' });
    expect(turns.claims).toStrictEqual([]);
  });

  test('lets a player and the game master of the table ask', async () => {
    expect(ok(await setup().handler('u1', body)).ran).toBe('gm');
    expect(ok(await setup().handler(OWNER, body)).ran).toBe('gm');
  });

  test('asks for the step with the lease of the function', async () => {
    const { handler, turns } = setup({ claim: null });
    await handler('u1', body);
    expect(turns.claims).toStrictEqual([{ campaignId: CAMPAIGN, leaseSeconds: 150 }]);
  });
});

describe('when there is no step', () => {
  test('says none and reads where the round stands', async () => {
    const { handler, turns, requests } = setup({ claim: null, position: position() });
    expect(await handler('u1', body)).toStrictEqual({ ok: true, ran: 'none', next: 'run' });
    expect(turns.positions).toStrictEqual([CAMPAIGN]);
    expect(requests).toStrictEqual([]);
  });

  test('says idle for a table with no round', async () => {
    const { handler } = setup({ claim: null, position: null });
    expect(await handler('u1', body)).toStrictEqual({ ok: true, ran: 'none', next: 'idle' });
  });
});

describe('the game master of the AI', () => {
  test('plays the turn as the owner and writes its lines as the AI game master', async () => {
    const { handler, turns, reserved, actors, gmLoads, roundLog } = setup({
      steps: [{ narration: [...say('La puerta cruje.'), ...voice(T1, 'Quién va.')] }],
      after: position(),
    });
    expect(await handler('u1', body)).toStrictEqual({ ok: true, ran: 'gm', next: 'run' });
    expect(reserved).toStrictEqual([OWNER]);
    expect(actors).toStrictEqual([{ kind: 'ai_gm' }]);
    expect(turns.finished).toStrictEqual([
      {
        campaignId: CAMPAIGN,
        leaseId: LEASE,
        proposalId: null,
        events: [
          { actor: { kind: 'ai_gm' }, kind: 'narration', body: { text: 'La puerta cruje.' } },
          {
            actor: { kind: 'ai_gm' },
            kind: 'speech',
            body: { tokenId: T1, name: 'Aldara', text: 'Quién va.' },
          },
        ],
      },
    ]);
    expect(turns.failed).toStrictEqual([]);
    expect(gmLoads).toStrictEqual([
      {
        userId: OWNER,
        campaignId: CAMPAIGN,
        boardId: 'b0000000-0000-4000-8000-000000000001',
        input: null,
        turns: [{ author: 'Ana', text: LAST_LINE }],
      },
    ]);
    expect(roundLog.queries).toStrictEqual([{ campaignId: CAMPAIGN, upTo: 17, withGm: true }]);
  });

  test('drops a narration that says again the last lines of the table', async () => {
    const { handler, turns } = setup({
      steps: [{ narration: [...say(LAST_LINE), ...say('¿Qué hacéis?')] }],
    });
    await handler('u1', body);
    expect(turns.finished[0]?.events).toStrictEqual([
      { actor: { kind: 'ai_gm' }, kind: 'narration', body: { text: '¿Qué hacéis?' } },
    ]);
  });

  test('keeps a voice whose token is not on the board as narration', async () => {
    const { handler, turns } = setup({
      gmScene: { blocks: [], speakerIds: ['npc-1'], gmMode: 'ia' },
      steps: [{ narration: voice('npc-1', 'Alto.') }],
    });
    await handler('u1', body);
    expect(turns.finished[0]?.events).toStrictEqual([
      { actor: { kind: 'ai_gm' }, kind: 'narration', body: { text: 'Alto.' } },
    ]);
  });

  test('keeps every voice as narration when the board cannot be read to name the tokens', async () => {
    const { handler, turns } = setup({
      boardGone: true,
      steps: [{ narration: voice(T1, 'Quién va.') }],
    });
    await handler('u1', body);
    expect(turns.finished[0]?.events).toStrictEqual([
      { actor: { kind: 'ai_gm' }, kind: 'narration', body: { text: 'Quién va.' } },
    ]);
  });

  test('says what the round does next from where the finish left it', async () => {
    const waiting = position({ phase: 'gm', gmStep: 'review' });
    expect(ok(await setup({ after: waiting }).handler('u1', body)).next).toBe('wait');
    expect(ok(await setup({ after: players }).handler('u1', body)).next).toBe('idle');
    expect(ok(await setup({ after: position() }).handler('u1', body)).next).toBe('run');
  });

  test('reads the position again when the lease is no longer the one held', async () => {
    const { handler, turns } = setup({ after: null, position: position() });
    expect(await handler('u1', body)).toStrictEqual({ ok: true, ran: 'gm', next: 'run' });
    expect(turns.positions).toStrictEqual([CAMPAIGN]);
  });

  test('does not read the position again when the finish said it', async () => {
    const { handler, turns } = setup({ after: position() });
    await handler('u1', body);
    expect(turns.positions).toStrictEqual([]);
  });

  test('reads the result of a roll in the next step and writes what it narrates after it', async () => {
    const { handler, turns } = setup({
      steps: [{ toolCalls: [rollCall] }, { narration: say('Lo logra.') }],
    });
    await handler('u1', body);
    expect(turns.finished[0]?.events).toStrictEqual([
      { actor: { kind: 'ai_gm' }, kind: 'narration', body: { text: 'Lo logra.' } },
    ]);
  });
});

describe('the copilot', () => {
  test('stores a proposal and finishes the step with it and no events', async () => {
    const { handler, turns, proposals, actors, gmLoads } = setup({
      claim: gmClaim('copiloto'),
      steps: [{ narration: say('Propongo esto.') }],
      after: position({ phase: 'gm', gmStep: 'review' }),
    });
    expect(await handler('u1', body)).toStrictEqual({ ok: true, ran: 'proposal', next: 'wait' });
    expect(proposals.kept).toHaveLength(1);
    expect(proposals.kept[0]).toMatchObject({
      campaignId: CAMPAIGN,
      requestedBy: OWNER,
      input: null,
    });
    expect(turns.finished).toStrictEqual([
      { campaignId: CAMPAIGN, leaseId: LEASE, events: [], proposalId: proposals.kept[0]?.id },
    ]);
    expect(actors).toStrictEqual([{ kind: 'ai_gm' }]);
    expect(gmLoads).toHaveLength(1);
  });

  test('fails the step when the model could not propose', async () => {
    const { handler, turns } = setup({
      claim: gmClaim('copiloto'),
      steps: [{ error: 'timeout' }],
      after: position({ phase: 'gm', gmStep: 'ai', retryAt: NOW + 10_000 }),
    });
    expect(await handler('u1', body)).toStrictEqual({ ok: true, ran: 'proposal', next: 'wait' });
    expect(turns.finished).toStrictEqual([]);
    expect(turns.failed).toStrictEqual([
      { campaignId: CAMPAIGN, leaseId: LEASE, error: 'timeout', retryable: true },
    ]);
  });
});

describe('a companion', () => {
  test('says nothing when it only says again the last lines of the table', async () => {
    const { handler, turns } = setup({
      claim: companionClaim,
      steps: [{ narration: say(LAST_LINE) }],
      after: players,
    });
    await handler('u1', body);
    expect(turns.finished[0]?.events).toStrictEqual([]);
  });

  test('plays its own turn from the last lines of everybody and writes as its seat', async () => {
    const { handler, turns, actors, companionLoads, roundLog, reserved } = setup({
      claim: companionClaim,
      steps: [{ narration: voice(T1, 'Cuidado.') }],
      after: players,
    });
    expect(await handler('u1', body)).toStrictEqual({ ok: true, ran: 'companion', next: 'idle' });
    const actor = { kind: 'companion', seatId: SEAT };
    expect(actors).toStrictEqual([actor]);
    expect(roundLog.queries).toStrictEqual([{ campaignId: CAMPAIGN, upTo: null, withGm: false }]);
    expect(companionLoads).toStrictEqual([
      {
        userId: OWNER,
        campaignId: CAMPAIGN,
        boardId: 'b0000000-0000-4000-8000-000000000001',
        companionId: 'ch1',
        input: null,
        turns: [{ author: 'Ana', text: LAST_LINE }],
      },
    ]);
    expect(reserved).toStrictEqual([OWNER]);
    expect(turns.finished).toStrictEqual([
      {
        campaignId: CAMPAIGN,
        leaseId: LEASE,
        proposalId: null,
        events: [
          { actor, kind: 'speech', body: { tokenId: T1, name: 'Aldara', text: 'Cuidado.' } },
        ],
      },
    ]);
  });

  test('says run while more companions are to act', async () => {
    const { handler } = setup({ claim: companionClaim, after: position() });
    expect(ok(await handler('u1', body)).next).toBe('run');
  });

  test('is skipped, without a retry, when its seat has no character', async () => {
    const { handler, turns, requests } = setup({ claim: companionClaim, companion: null });
    await handler('u1', body);
    expect(requests).toStrictEqual([]);
    expect(turns.failed).toStrictEqual([
      { campaignId: CAMPAIGN, leaseId: LEASE, error: 'no_board', retryable: false },
    ]);
  });

  test('is skipped, without a retry, when the board has no such companion', async () => {
    const { handler, turns } = setup({ claim: companionClaim, companionScene: null });
    await handler('u1', body);
    expect(turns.failed).toStrictEqual([
      { campaignId: CAMPAIGN, leaseId: LEASE, error: 'no_board', retryable: false },
    ]);
  });

  test('fails a step of a model that could not answer', async () => {
    const { handler, turns } = setup({ claim: companionClaim, steps: [{ error: 'unavailable' }] });
    expect(ok(await handler('u1', body)).ran).toBe('companion');
    expect(turns.failed).toStrictEqual([
      { campaignId: CAMPAIGN, leaseId: LEASE, error: 'unavailable', retryable: true },
    ]);
  });
});

describe('a step that fails', () => {
  test.each([
    ['unavailable', true],
    ['timeout', true],
    ['invalid_reply', true],
  ] as const)('fails %s with a retry', async (error, retryable) => {
    const { handler, turns } = setup({ steps: [{ error }] });
    await handler('u1', body);
    expect(turns.failed).toStrictEqual([
      { campaignId: CAMPAIGN, leaseId: LEASE, error, retryable },
    ]);
    expect(turns.finished).toStrictEqual([]);
  });

  test('fails the budget with no retry', async () => {
    const { handler, turns } = setup({ spent: 5_000_000 });
    await handler('u1', body);
    expect(turns.failed).toStrictEqual([
      { campaignId: CAMPAIGN, leaseId: LEASE, error: 'out_of_budget', retryable: false },
    ]);
  });

  test('fails a table with no board and no scene without a retry, and never asks the model', async () => {
    const noBoard = setup({ board: null });
    await noBoard.handler('u1', body);
    expect(noBoard.turns.failed).toStrictEqual([
      { campaignId: CAMPAIGN, leaseId: LEASE, error: 'no_board', retryable: false },
    ]);
    expect(noBoard.requests).toStrictEqual([]);
    expect(noBoard.roundLog.queries).toStrictEqual([]);

    const noScene = setup({ gmScene: null });
    await noScene.handler('u1', body);
    expect(noScene.turns.failed[0]).toMatchObject({ error: 'no_board', retryable: false });
    expect(noScene.requests).toStrictEqual([]);
  });

  test('does not take a turn that the code refused for silence', async () => {
    const { handler, turns } = setup({
      steps: Array.from({ length: 4 }, () => ({ narration: voice('unknown', 'x') })),
    });
    await handler('u1', body);
    expect(turns.failed[0]).toMatchObject({ error: 'invalid_reply', retryable: true });
    expect(turns.finished).toStrictEqual([]);
  });

  test('keeps the lines of a turn whose first answer was refused and the second was not', async () => {
    const { handler, turns } = setup({
      steps: [{ narration: voice('unknown', 'x') }, { narration: say('Al fin.') }],
    });
    await handler('u1', body);
    expect(turns.failed).toStrictEqual([]);
    expect(turns.finished[0]?.events).toStrictEqual([
      { actor: { kind: 'ai_gm' }, kind: 'narration', body: { text: 'Al fin.' } },
    ]);
  });

  test('finishes a turn that is silent by choice, with no lines', async () => {
    const { handler, turns } = setup({ claim: companionClaim, steps: [{ narration: [] }] });
    await handler('u1', body);
    expect(turns.failed).toStrictEqual([]);
    expect(turns.finished[0]?.events).toStrictEqual([]);
  });

  test.each([
    ['the game master', undefined],
    ['a companion', companionClaim],
  ])(
    'fails %s without a retry and without asking anything when no model is wired',
    async (_name, claim) => {
      const { handler, turns, requests, roundLog, gmLoads, companionLoads } = setup({
        modelConfigured: false,
        ...(claim ? { claim } : {}),
        after: players,
      });
      expect(await handler('u1', body)).toStrictEqual({
        ok: true,
        ran: claim ? 'companion' : 'gm',
        next: 'idle',
      });
      expect(turns.failed).toStrictEqual([
        { campaignId: CAMPAIGN, leaseId: LEASE, error: 'not_configured', retryable: false },
      ]);
      expect(turns.finished).toStrictEqual([]);
      expect([requests, roundLog.queries, gmLoads, companionLoads]).toStrictEqual([[], [], [], []]);
    },
  );

  test('turns a throw of the scene into an unavailable that may be tried again, and logs it', async () => {
    const { handler, turns, logs } = setup({ sceneThrows: true });
    expect(ok(await handler('u1', body)).ran).toBe('gm');
    expect(turns.failed).toStrictEqual([
      { campaignId: CAMPAIGN, leaseId: LEASE, error: 'unavailable', retryable: true },
    ]);
    expect(logs).toStrictEqual(['advance_step_threw']);
  });

  test('says wait when the failure left a retry for later, and idle when it gave up', async () => {
    const later = position({ phase: 'gm', gmStep: 'ai', retryAt: NOW + 10_000 });
    expect(
      ok(await setup({ steps: [{ error: 'timeout' }], after: later }).handler('u1', body)).next,
    ).toBe('wait');
    expect(
      ok(await setup({ steps: [{ error: 'timeout' }], after: players }).handler('u1', body)).next,
    ).toBe('idle');
  });
});

describe('nextOf', () => {
  const ai = position({ phase: 'gm', gmStep: 'ai' });

  test.each([
    ['no round', null, 'idle'],
    ['the players', players, 'idle'],
    [
      'the players even with a retry written',
      position({ phase: 'players', retryAt: NOW + 1 }),
      'idle',
    ],
    ['the companions', position(), 'run'],
    ['the AI game master', ai, 'run'],
    ['a retry due now', { ...ai, retryAt: NOW }, 'run'],
    ['a retry due before', { ...ai, retryAt: NOW - 1 }, 'run'],
    ['a retry a moment away', { ...ai, retryAt: NOW + 1 }, 'wait'],
    ['a companion retry a moment away', position({ retryAt: NOW + 1 }), 'wait'],
    ['a step in hand', { ...ai, busy: true }, 'wait'],
    ['a companion step in hand', position({ busy: true }), 'wait'],
    ['the review of the copilot', position({ phase: 'gm', gmStep: 'review' }), 'wait'],
    ['a person who answers', position({ phase: 'gm', gmStep: 'person' }), 'wait'],
  ] as const)('is %s', (_name, where, next) => {
    expect(nextOf(where, NOW)).toBe(next);
  });
});
