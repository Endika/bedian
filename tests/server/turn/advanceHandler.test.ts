import { describe, expect, test } from 'vitest';
import { DEFAULT_TURN_LIMITS } from '../../../src/server/ai/gmTurnHandler';
import { nextOf } from '../../../src/server/turn/advanceHandler';
import { T1, T2 } from '../board/boardFixtures';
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
  SEAT,
  say,
  setup,
  voice,
  walk,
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
});

describe('the notes of the session', () => {
  test('are asked for the owner once the game master has played', async () => {
    const { handler, noted } = setup();
    await handler('u1', body);
    expect(noted).toStrictEqual([[OWNER, CAMPAIGN]]);
  });

  test('are left for later when the step failed or was of a companion', async () => {
    const failed = setup({ sceneThrows: true });
    await failed.handler('u1', body);
    const companion = setup({ claim: companionClaim, steps: [{ narration: say('Voy.') }] });
    await companion.handler('u1', body);
    expect([failed.noted, companion.noted]).toStrictEqual([[], []]);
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
  test('names who speaks on the board it took the table to, and on the one it left', async () => {
    const { deps, handler, turns } = setup({
      steps: [{ narration: [...voice(T1, 'Vamos.'), ...voice(T2, 'Ya estamos.')] }],
    });
    const NEW = 'b0000000-0000-4000-8000-000000000002';
    const old = await deps.boards.load('b0000000-0000-4000-8000-000000000001');
    if (!old) throw new Error('no board');
    const active = [old.id, NEW];
    turns.activeBoard = async () => active.shift() ?? null;
    const only = (id: string) => ({ ...old, tokens: old.tokens.filter((one) => one.id === id) });
    const load = async (boardId: string) => only(boardId === NEW ? T2 : T1);
    deps.boards = { ...deps.boards, load };
    await handler('u1', body);
    expect(
      turns.finished[0]?.events.map(({ kind, body: said }) => [
        kind,
        'name' in said ? said.name : null,
      ]),
    ).toStrictEqual(
      old.tokens.filter(({ id }) => [T1, T2].includes(id)).map(({ label }) => ['speech', label]),
    );
  });

  test('still names them on the board it was played on when none is active any more', async () => {
    const { deps, handler, turns } = setup({ steps: [{ narration: voice(T1, 'Vamos.') }] });
    const active = ['b0000000-0000-4000-8000-000000000001'];
    turns.activeBoard = async () => active.shift() ?? null;
    const loads: string[] = [];
    const { load } = deps.boards;
    deps.boards = {
      ...deps.boards,
      load: async (id) => {
        loads.push(id);
        return load(id);
      },
    };
    await handler('u1', body);
    expect(turns.finished[0]?.events[0]?.kind).toBe('speech');
    expect(loads).toStrictEqual(['b0000000-0000-4000-8000-000000000001']);
  });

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

  test('reads the scene again, with the same turns, once somebody has walked', async () => {
    const { handler, gmLoads } = setup({
      steps: [{ toolCalls: [walk] }, { narration: say('Vais.') }],
    });
    await handler('u1', body);
    expect(gmLoads).toHaveLength(2);
    expect(gmLoads[1]).toStrictEqual(gmLoads[0]);
  });
});

describe('what the game master is doing', () => {
  const steps = [{ narration: [], toolCalls: [walk] }, { narration: say('Andas.') }];
  const maxSteps = DEFAULT_TURN_LIMITS.maxSteps;

  test('is told to the table before each step, under the lease', async () => {
    const { handler, turns } = setup({ steps });
    await handler('u1', body);
    expect(turns.told).toStrictEqual([
      { leaseId: LEASE, progress: { doing: 'reading', step: 1, maxSteps } },
      { leaseId: LEASE, progress: { doing: 'moving', step: 2, maxSteps } },
    ]);
  });

  test('never stops the step when it cannot be told: the failure is logged', async () => {
    const { handler, turns, logs } = setup({ steps, progressThrows: true });
    await handler('u1', body);
    expect(turns.finished[0]?.events).toHaveLength(1);
    expect(logs).toStrictEqual(['advance_progress_threw', 'advance_progress_threw']);
  });
});

describe('the townsfolk', () => {
  const BOARD_ID = 'b0000000-0000-4000-8000-000000000001';

  test('walk before the game master reads the scene, so that it narrates where they stand', async () => {
    const { handler, trace, walked } = setup({ steps: [{ narration: say('Pasa la ronda.') }] });
    await handler('u1', body);
    expect(trace).toStrictEqual(['walk', 'scene', 'notes']);
    expect(walked).toStrictEqual([BOARD_ID]);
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
});

describe('a step that fails', () => {
  test.each([['invalid_reply', true]] as const)(
    'fails %s with a retry',
    async (error, retryable) => {
      const { handler, turns } = setup({ steps: [{ error }] });
      await handler('u1', body);
      expect(turns.failed).toStrictEqual([
        { campaignId: CAMPAIGN, leaseId: LEASE, error, retryable },
      ]);
      expect(turns.finished).toStrictEqual([]);
    },
  );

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
      steps: Array.from({ length: DEFAULT_TURN_LIMITS.maxSteps }, () => ({
        narration: voice('unknown', 'x'),
      })),
    });
    await handler('u1', body);
    expect(turns.failed[0]).toMatchObject({ error: 'invalid_reply', retryable: true });
    expect(turns.finished).toStrictEqual([]);
  });

  test.each([
    ['unavailable', 'unavailable', true],
    ['timeout', 'timeout', true],
    ['invalid_reply', 'invalid_reply', true],
    ['out_of_budget', 'out_of_budget', false],
  ] as const)(
    'does not take a turn cut short by %s with nothing told for an answer',
    async (error, failure, retryable) => {
      const { handler, turns } = setup({
        steps: [{ narration: [], toolCalls: [walk] }, { error }],
      });
      await handler('u1', body);
      expect(turns.failed).toStrictEqual([
        { campaignId: CAMPAIGN, leaseId: LEASE, error: failure, retryable },
      ]);
      expect(turns.finished).toStrictEqual([]);
    },
  );

  test('nor one that spent every step on calls', async () => {
    const { handler, turns } = setup({
      steps: Array.from({ length: DEFAULT_TURN_LIMITS.maxSteps }, () => ({
        narration: [],
        toolCalls: [walk],
      })),
    });
    await handler('u1', body);
    expect(turns.failed[0]).toMatchObject({ error: 'timeout', retryable: true });
    expect(turns.told.slice(-2).map(({ progress }) => progress.doing)).toStrictEqual([
      'moving',
      'telling',
    ]);
  });

  test('keeps what was told before it was cut short', async () => {
    const { handler, turns } = setup({
      steps: [{ narration: say('Andas.'), toolCalls: [walk] }, { error: 'unavailable' }],
    });
    await handler('u1', body);
    expect(turns.failed).toStrictEqual([]);
    expect(turns.finished[0]?.events).toHaveLength(1);
  });

  test('takes for an answer a turn that came to its end with nothing to tell', async () => {
    const { handler, turns } = setup({
      steps: [{ narration: [], toolCalls: [walk] }, { narration: [] }, { narration: [] }],
    });
    await handler('u1', body);
    expect(turns.failed).toStrictEqual([]);
    expect(turns.finished[0]?.events).toStrictEqual([]);
  });

  test('lets a creature or a companion end a cut turn in silence', async () => {
    const steps = [{ narration: [], toolCalls: [walk] }, { error: 'unavailable' as const }];
    const combat = { combatId: CAMPAIGN, round: 1, position: 0, kind: 'foe' as const };
    const foe = setup({ claim: { ...gmClaim(), combat }, steps });
    await foe.handler('u1', body);
    expect(foe.turns.failed).toStrictEqual([]);
    const friend = setup({ claim: companionClaim, steps });
    await friend.handler('u1', body);
    expect(friend.turns.failed).toStrictEqual([]);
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

  test.each([['a companion', companionClaim]])(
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
});

describe('nextOf', () => {
  const ai = position({ phase: 'gm', gmStep: 'ai' });

  test.each([['a retry due now', { ...ai, retryAt: NOW }, 'run']] as const)(
    'is %s',
    (_name, where, next) => {
      expect(nextOf(where, NOW)).toBe(next);
    },
  );
});
