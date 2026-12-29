import { describe, expect, test } from 'vitest';
import { GM_COMBAT_TOOLS, GM_TOOLS } from '../../../src/application/ai/gmTools';
import { spokeEvents, validateNarration } from '../../../src/application/ai/narration';
import { validateToolCall } from '../../../src/application/ai/validateToolCall';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { PRICES } from '../../../src/domain/ai/CostLedger';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import { createScriptedGameMaster } from '../../../src/infrastructure/ai/scriptedGameMaster';
import { createGmTurnHandler, DEFAULT_TURN_LIMITS } from '../../../src/server/ai/gmTurnHandler';
import type { NewAiCall } from '../../../src/server/ai/ports';
import { createMoveHandler } from '../../../src/server/board/moveHandler';
import { createPatchHandler } from '../../../src/server/board/patchHandler';
import { createRollHandler } from '../../../src/server/dice/rollHandler';
import { createFakeAiCombat } from '../../fakes/fakeAiCombat';
import { createFakeProposalStore } from '../../fakes/fakeProposalStore';
import { createFakeRollStore } from '../../fakes/fakeRollStore';
import { createFakeSearch } from '../../fakes/fakeSearch';
import { noBoardYet, noTravel } from '../../fakes/fakeTravel';
import { noConcentration, noLastingEffect } from '../../fakes/noConcentration';
import { noDoors } from '../../fakes/noDoors';
import { noGift } from '../../fakes/noGift';
import { noRest } from '../../fakes/noRest';
import { noRollEvents } from '../../fakes/rollEvents';
import { sequenceRng } from '../../fakes/sequenceRng';
import { boardToken, T1, table } from '../board/boardFixtures';
import { BOARD, body, CAMPAIGN, GM, move, ok, rollCall, say, setup } from './gmTurnHarness';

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
      touch: async () => ({ ok: true, trap: null }),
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
      boardOfPlace: noBoardYet,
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

  test('the scene is asked for again once somebody has walked', async () => {
    const { handler, loads } = setup({ steps: [{ toolCalls: [move('m1', T1, 3, 1)] }, {}] });
    await handler(GM, body());
    expect(loads).toHaveLength(2);
    expect(loads[1]).toStrictEqual(loads[0]);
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
