import { describe, expect, test } from 'vitest';
import { GM_COMBAT_TOOLS, GM_TOOLS } from '../../../src/application/ai/gmTools';
import { spokeEvents, validateNarration } from '../../../src/application/ai/narration';
import { validateToolCall } from '../../../src/application/ai/validateToolCall';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import {
  createGmTurnHandler,
  DEFAULT_TURN_LIMITS,
  GM_CALL_TIMEOUT_MS,
  GM_MAX_OUTPUT_TOKENS,
} from '../../../src/server/ai/gmTurnHandler';
import { createFakeAiCombat } from '../../fakes/fakeAiCombat';
import { createFakeProposalStore } from '../../fakes/fakeProposalStore';
import { createFakeSearch } from '../../fakes/fakeSearch';
import { noBoardYet, noTravel } from '../../fakes/fakeTravel';
import { noConcentration, noLastingEffect } from '../../fakes/noConcentration';
import { noDoors } from '../../fakes/noDoors';
import { noGift } from '../../fakes/noGift';
import { noRest } from '../../fakes/noRest';
import { table } from '../board/boardFixtures';
import {
  body,
  CAMPAIGN,
  GM,
  HAIKU,
  HAIKU_COST,
  ok,
  rollCall,
  type Step,
  say,
  setup,
  USAGE,
} from './gmTurnHarness';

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

  test('keeps the last one to tell what happened, unless it is told already', async () => {
    const asked = async (first: Step, maxSteps = 3) => {
      const { handler, requests } = setup({
        limits: { maxSteps },
        steps: [first, always(), always()],
      });
      await handler(GM, body());
      return requests.map(({ mustTell }) => mustTell);
    };
    expect(await asked(always())).toStrictEqual([undefined, undefined, true]);
    expect(await asked(always(), 1)).toStrictEqual([undefined]);
    const told = { ...always(), narration: say('Entráis.') };
    expect(await asked(told)).toStrictEqual([undefined, undefined, undefined]);
  });
});

describe('a turn that did something and told nothing', () => {
  const done = { toolCalls: [rollCall('r')] };
  const playing = async (...steps: Step[]) => {
    const { handler, requests } = setup({ limits: { maxSteps: 6 }, steps });
    const { blocks } = ok(await handler(GM, body()));
    return { blocks, requests };
  };

  test('is asked to tell it before it ends', async () => {
    const { blocks, requests } = await playing(done, {}, { narration: say('Falla.') });
    expect(blocks).toStrictEqual(say('Falla.'));
    expect(requests.map(({ mustTell }) => mustTell)).toStrictEqual([undefined, undefined, true]);
    expect(JSON.stringify(requests[2])).toContain('- nothing was told: the table does not know');
  });

  test('is asked only once', async () => {
    expect((await playing(done, {}, {}, {})).requests).toHaveLength(3);
  });

  test('is let be when it was told along with the calls, or when nothing was done', async () => {
    const told = { ...done, narration: say('Falla.') };
    expect((await playing(told, {}, {})).requests).toHaveLength(2);
    expect((await playing({}, {}, {})).requests).toHaveLength(1);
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
      touch: async () => ({ ok: true, trap: null }),
      move: async () => ({ ok: false, error: 'unavailable' }),
      patch: async () => ({ ok: false, error: 'unavailable' }),
      roll: async () => ({ ok: false, error: 'unavailable' }),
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

describe('the limits of one Bedrock call', () => {
  test('are 1 024 tokens and 30 s, under the time budget of the turn', () => {
    expect(GM_MAX_OUTPUT_TOKENS).toBe(1_024);
    expect(GM_CALL_TIMEOUT_MS).toBe(30_000);
    expect(GM_CALL_TIMEOUT_MS).toBeLessThan(DEFAULT_TURN_LIMITS.timeBudgetMs);
  });
});
