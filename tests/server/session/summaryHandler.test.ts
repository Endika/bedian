import { describe, expect, test } from 'vitest';
import { MAX_CALLS_AT_ONCE, MAX_PARTS } from '../../../src/application/ai/sessionSummary';
import { PRICES } from '../../../src/domain/ai/CostLedger';
import { DEFAULT_LIMITS } from '../../../src/server/ai/budget';
import type { TextModelPort } from '../../../src/server/ai/dossierPorts';
import type {
  ClaimResult,
  FinishedState,
  SummaryError,
  SummaryReader,
  SummaryTexts,
} from '../../../src/server/session/ports';
import {
  createSummaryHandler,
  SUMMARY_CALL_TIMEOUT_MS,
  SUMMARY_ESTIMATE_MICROUSD,
  SUMMARY_MAX_OUTPUT_TOKENS,
  type SummaryOutcome,
} from '../../../src/server/session/summaryHandler';
import { createFakeSpendReserver } from '../../fakes/fakeSpendReserver';
import { SCRIPTED_USAGE } from '../../fakes/scriptedTextModel';

const CAMPAIGN = '11111111-1111-4111-8111-111111111111';
const GM = 'user-gm';
const LEASE = '22222222-2222-4222-8222-222222222222';
const BODY = { campaignId: CAMPAIGN, number: 2 };
const CLAIMED: ClaimResult = {
  status: 'claimed',
  claim: { leaseId: LEASE, fromSeq: 5, toSeq: 40 },
};

type Line = { text: string };

function setup(
  options: {
    role?: 'gm' | 'player' | null;
    claim?: ClaimResult;
    configured?: boolean;
    outcome?: SummaryOutcome | 'throws';
    finish?: FinishedState | null;
    fail?: boolean;
    loadFails?: boolean;
    callModel?: boolean;
  } = {},
) {
  const calls: string[] = [];
  const claims: unknown[][] = [];
  const loads: [string, number, number, SummaryReader][] = [];
  const finished: [string, number, string, SummaryTexts][] = [];
  const failed: [string, number, string, SummaryError][] = [];
  const summarised: {
    model: TextModelPort;
    input: { group: readonly Line[]; gm: readonly Line[] };
  }[] = [];
  const logs: string[] = [];
  const reserver = createFakeSpendReserver();
  const handle = createSummaryHandler<Line>({
    roles: {
      roleOf: async (campaignId, userId) => {
        calls.push(`role ${campaignId} ${userId}`);
        return options.role === undefined ? 'gm' : options.role;
      },
    },
    store: {
      claim: async (...args) => {
        calls.push('claim');
        claims.push(args);
        return options.claim ?? CLAIMED;
      },
      finish: async (...args) => {
        calls.push('finish');
        finished.push(args);
        return options.finish === undefined ? 'ready' : options.finish;
      },
      fail: async (...args) => {
        calls.push('fail');
        failed.push(args);
        return options.fail ?? true;
      },
    },
    lines: {
      load: async (campaignId, from, to, reader) => {
        calls.push(`load ${reader}`);
        loads.push([campaignId, from, to, reader]);
        if (options.loadFails) throw new Error('down');
        return [{ text: reader }];
      },
    },
    leaseSeconds: 150,
    modelConfigured: options.configured ?? true,
    model: {
      complete: async () => ({
        ok: true,
        text: 'Hola',
        usage: { ...SCRIPTED_USAGE, model: 'eu.anthropic.claude-sonnet-4-6' },
      }),
    },
    reserver,
    clock: { now: () => new Date('2027-01-01T00:00:00Z') },
    budget: DEFAULT_LIMITS,
    prices: PRICES,
    log: (code) => logs.push(code),
    summarise: async (model, input) => {
      calls.push('summarise');
      summarised.push({ model, input });
      if (options.outcome === 'throws') throw new Error('boom');
      if (options.callModel) await model.complete({ system: 's', user: 'u' });
      return options.outcome ?? { ok: true, summary: 'Grupo.', summaryGm: 'Máster.' };
    },
  });
  return { handle, calls, claims, loads, finished, failed, summarised, logs, reserver };
}

describe('the request', () => {
  test('is refused when it is not a request for a summary', async () => {
    const { handle, calls } = setup();
    expect(await handle(GM, { campaignId: 'x' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(calls).toStrictEqual([]);
  });

  test.each(['player', null] as const)(
    'is for the game master only: %s gets not found, and nothing is claimed',
    async (role) => {
      const { handle, calls } = setup({ role });
      expect(await handle(GM, BODY)).toStrictEqual({ ok: false, error: 'not_found' });
      expect(calls).toStrictEqual([`role ${CAMPAIGN} ${GM}`]);
    },
  );

  test('asks the database for the work, with the lease and whether it is a retry', async () => {
    const { handle, claims } = setup();
    await handle(GM, { ...BODY, retry: true });
    await handle(GM, BODY);
    expect(claims).toStrictEqual([
      [CAMPAIGN, 2, 150, true],
      [CAMPAIGN, 2, 150, false],
    ]);
  });
});

describe('when there is nothing to do', () => {
  test.each(['busy', 'by_hand', 'settled', 'open'] as const)(
    'says why: %s, and makes no call',
    async (status) => {
      const { handle, calls } = setup({ claim: { status } });
      expect(await handle(GM, BODY)).toStrictEqual({ ok: true, status });
      expect(calls).toStrictEqual([`role ${CAMPAIGN} ${GM}`, 'claim']);
    },
  );

  test('a session that is not there is not found', async () => {
    const { handle } = setup({ claim: { status: 'missing' } });
    expect(await handle(GM, BODY)).toStrictEqual({ ok: false, error: 'not_found' });
  });
});

describe('the work', () => {
  test('reads the lines of each reader apart, in the stretch of the session', async () => {
    const { handle, loads, summarised } = setup();
    await handle(GM, BODY);
    expect(loads).toStrictEqual([
      [CAMPAIGN, 5, 40, 'group'],
      [CAMPAIGN, 5, 40, 'gm'],
    ]);
    expect(summarised[0]?.input).toStrictEqual({
      group: [{ text: 'group' }],
      gm: [{ text: 'gm' }],
    });
  });

  test('stores both texts under the lease and says what the session came to', async () => {
    const { handle, finished } = setup();
    expect(await handle(GM, BODY)).toStrictEqual({ ok: true, status: 'ready' });
    expect(finished).toStrictEqual([
      [CAMPAIGN, 2, LEASE, { summary: 'Grupo.', summaryGm: 'Máster.' }],
    ]);
  });

  test('a session in which nothing was said is empty', async () => {
    const { handle } = setup({
      outcome: { ok: true, summary: null, summaryGm: null },
      finish: 'empty',
    });
    expect(await handle(GM, BODY)).toStrictEqual({ ok: true, status: 'empty' });
  });

  test('if a person wrote the summary meanwhile, what the model wrote goes nowhere', async () => {
    const { handle } = setup({ finish: null });
    expect(await handle(GM, BODY)).toStrictEqual({ ok: true, status: 'by_hand' });
  });

  test('the model is metered as the person who asked, in the campaign, with its estimate booked before the call', async () => {
    const { handle, summarised, reserver } = setup({ callModel: true });
    await handle(GM, BODY);
    expect(summarised).toHaveLength(1);
    expect(reserver.bookings).toHaveLength(1);
    expect(reserver.bookings[0]).toMatchObject({
      userId: GM,
      campaignId: CAMPAIGN,
      microusd: SUMMARY_ESTIMATE_MICROUSD,
    });
    expect(reserver.bookings[0]?.settled).not.toBeNull();
  });
});

describe('when it fails', () => {
  test('the session says failed with the reason, and the cap that was hit', async () => {
    const { handle, failed, finished } = setup({
      outcome: { ok: false, error: 'out_of_budget', scope: 'monthly' },
    });
    expect(await handle(GM, BODY)).toStrictEqual({
      ok: true,
      status: 'failed',
      reason: 'out_of_budget',
      scope: 'monthly',
    });
    expect(failed).toStrictEqual([[CAMPAIGN, 2, LEASE, 'out_of_budget']]);
    expect(finished).toStrictEqual([]);
  });

  test('a reason without a cap has none', async () => {
    const { handle } = setup({ outcome: { ok: false, error: 'too_long' } });
    expect(await handle(GM, BODY)).toStrictEqual({
      ok: true,
      status: 'failed',
      reason: 'too_long',
    });
  });

  test('with no model wired, it fails as not configured and asks for nothing', async () => {
    const { handle, calls, failed } = setup({ configured: false });
    expect(await handle(GM, BODY)).toStrictEqual({
      ok: true,
      status: 'failed',
      reason: 'not_configured',
    });
    expect(failed).toStrictEqual([[CAMPAIGN, 2, LEASE, 'not_configured']]);
    expect(calls).not.toContain('summarise');
    expect(calls).not.toContain('load group');
  });

  test.each(['throws', 'load'] as const)(
    'a failure that is thrown (%s) is unavailable, and logged without its text',
    async (how) => {
      const { handle, failed, logs } = setup(
        how === 'throws' ? { outcome: 'throws' } : { loadFails: true },
      );
      expect(await handle(GM, BODY)).toStrictEqual({
        ok: true,
        status: 'failed',
        reason: 'unavailable',
      });
      expect(failed).toStrictEqual([[CAMPAIGN, 2, LEASE, 'unavailable']]);
      expect(logs).toStrictEqual(['summary_threw']);
    },
  );

  test('if a person wrote the summary meanwhile, the failure is theirs to ignore', async () => {
    const { handle } = setup({ outcome: { ok: false, error: 'timeout' }, fail: false });
    expect(await handle(GM, BODY)).toStrictEqual({ ok: true, status: 'by_hand' });
  });
});

test('the calls of the longest session fit the time the work is held for', () => {
  const ROUNDS = Math.ceil((MAX_PARTS * 2 + 2) / MAX_CALLS_AT_ONCE);
  expect(SUMMARY_CALL_TIMEOUT_MS).toBe(30_000);
  expect(SUMMARY_MAX_OUTPUT_TOKENS).toBe(1_200);
  expect(ROUNDS * SUMMARY_CALL_TIMEOUT_MS).toBeLessThanOrEqual(120_000);
});
