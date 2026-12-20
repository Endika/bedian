import { describe, expect, test } from 'vitest';
import { nextOf } from '../../../src/server/turn/advanceHandler';
import { T1 } from '../board/boardFixtures';
import {
  body,
  CAMPAIGN,
  companionClaim,
  gmClaim,
  LAST_LINE,
  LEASE,
  NOW,
  OWNER,
  ok,
  players,
  position,
  rollCall,
  SEAT,
  say,
  setup,
  voice,
} from './advanceSetup';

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

describe('the townsfolk', () => {
  const BOARD_ID = 'b0000000-0000-4000-8000-000000000001';

  test('walk before the game master reads the scene, so that it narrates where they stand', async () => {
    const { handler, trace, walked } = setup({ steps: [{ narration: say('Pasa la ronda.') }] });
    await handler('u1', body);
    expect(trace).toStrictEqual(['walk', 'scene']);
    expect(walked).toStrictEqual([BOARD_ID]);
  });

  test('are asked to walk at every try of a step, and the database walks them once for each answer', async () => {
    const { handler, walked } = setup({ steps: [{ error: 'unavailable' }] });
    await handler('u1', body);
    await handler('u1', body);
    expect(walked).toStrictEqual([BOARD_ID, BOARD_ID]);
  });

  test('do not hold the step back when they cannot walk: it goes on and the failure is logged', async () => {
    const { handler, turns, logs, gmLoads } = setup({
      walkThrows: true,
      steps: [{ narration: say('La ronda sigue.') }],
    });
    expect(await handler('u1', body)).toMatchObject({ ok: true, ran: 'gm' });
    expect(logs).toStrictEqual(['advance_walk_threw']);
    expect(gmLoads).toHaveLength(1);
    expect(turns.failed).toStrictEqual([]);
    expect(turns.finished).toHaveLength(1);
  });

  test('stay where they are when the table has no board', async () => {
    const { handler, walked } = setup({ board: null });
    await handler('u1', body);
    expect(walked).toStrictEqual([]);
  });

  test('stay where they are in the step of the copilot and in that of a companion', async () => {
    const copilot = setup({ claim: gmClaim('copiloto'), steps: [{ narration: say('Propongo.') }] });
    await copilot.handler('u1', body);
    expect(copilot.walked).toStrictEqual([]);
    const companion = setup({ claim: companionClaim, steps: [{ narration: say('Hola.') }] });
    await companion.handler('u1', body);
    expect(companion.walked).toStrictEqual([]);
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
