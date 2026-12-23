import { describe, expect, test } from 'vitest';
import { composeGm, type GmCompositionDeps } from '../../src/composition/composeGm';
import { PRICES } from '../../src/domain/ai/CostLedger';
import { DEFAULT_LIMITS } from '../../src/server/ai/budget';
import { SUMMARY_ESTIMATE_MICROUSD } from '../../src/server/session/summaryHandler';
import { createFakeSpendReserver } from '../fakes/fakeSpendReserver';
import { createFakeTelemetry } from '../fakes/fakeTelemetry';
import { SCRIPTED_USAGE } from '../fakes/scriptedTextModel';
import { noCreatures } from '../server/ai/noDossier';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const LEASE = 'f0000000-0000-4000-8000-0000000000aa';
const GM = 'd0000000-0000-4000-8000-000000000001';
const JWT = 'aaa.bbb.ccc';
const PRICED = 'eu.anthropic.claude-sonnet-4-6';

const row = (
  seq: number,
  visibility: string,
  body: object,
  kind = 'narration',
  author: string | null = null,
) => ({
  seq,
  actor_kind: 'ai_gm',
  actor_user_id: null,
  actor_seat_id: null,
  kind,
  visibility,
  body,
  created_at: '2027-01-01T00:00:00Z',
  author,
  author_runs_table: false,
});

const PUBLIC = row(6, 'all', { text: 'Llegáis a la posada.' });
const SECRET = row(7, 'gm', { text: 'El posadero es el espía.' });

type Options = {
  role?: 'gm' | 'player' | null;
  claim?: unknown;
  configured?: boolean;
  dailySpent?: number;
  monthlySpent?: number;
  linesFail?: boolean;
  finish?: unknown;
  reply?: string;
  summaryText?: boolean;
};

function setup(options: Options = {}) {
  const rpcs: { fn: string; args: Record<string, unknown> }[] = [];
  const requests: { system: string; user: string }[] = [];
  const ownRequests: { system: string; user: string }[] = [];
  const logs: string[] = [];
  const reserver = createFakeSpendReserver({
    dailySpent: options.dailySpent ?? 0,
    monthlySpent: options.monthlySpent ?? 0,
  });
  const done = <T>(data: T, error: { code: string } | null = null) =>
    Promise.resolve({ data, error });
  const members = {
    select: () => members,
    eq: () => members,
    maybeSingle: () => done(options.role === null ? null : { role: options.role ?? 'gm' }),
  };
  const admin = {
    from: () => members,
    rpc(fn: string, args: Record<string, unknown>) {
      rpcs.push({ fn, args });
      if (fn === 'claim_session_summary') {
        return done(
          options.claim ?? {
            status: 'claimed',
            lease_id: LEASE,
            number: 3,
            from_seq: 5,
            to_seq: 40,
          },
        );
      }
      if (fn === 'session_summary_lines') {
        if (options.linesFail) return done(null, { code: 'XX000' });
        return done(args.p_reader === 'gm' ? [PUBLIC, SECRET] : [PUBLIC]);
      }
      if (fn === 'finish_session_summary')
        return done(options.finish === undefined ? 'ready' : options.finish);
      return done('failed');
    },
  };
  const telemetry = createFakeTelemetry();
  const handle = composeGm({
    admin: admin as unknown as GmCompositionDeps['admin'],
    gm: {
      takeTurn: async () => {
        throw new Error('the game master must not be asked');
      },
    },
    text: {
      complete: async (request) => {
        requests.push(request);
        return {
          ok: true,
          text:
            options.reply ??
            (request.user.includes('espía') ? 'Para el máster.' : 'Para el grupo.'),
          usage: { ...SCRIPTED_USAGE, model: PRICED },
        };
      },
    },
    ...(options.summaryText
      ? {
          summaryText: {
            complete: async (request: { system: string; user: string }) => {
              ownRequests.push(request);
              return {
                ok: true as const,
                text: 'Propio.',
                usage: { ...SCRIPTED_USAGE, model: PRICED },
              };
            },
          },
        }
      : {}),
    creatures: noCreatures,
    profiles: { load: async () => null },
    scenes: { load: async () => null },
    companionScenes: { load: async () => null },
    reserver,
    prices: PRICES,
    log: (code) => logs.push(code),
    telemetry,
    authApiFor: () => ({
      getUser: async () => ({ data: { user: { id: GM } }, error: null }),
    }),
    allowedOrigin: 'https://app.example',
    leaseSeconds: 150,
    ambientScripts: [],
    modelConfigured: options.configured ?? true,
  });
  const post = (body: unknown) =>
    handle(
      new Request('http://gm.local/', {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: JSON.stringify(body),
      }),
    );
  return { post, rpcs, requests, ownRequests, logs, reserver, telemetry };
}

const BODY = { action: 'summarise-session', campaignId: CAMPAIGN, number: 3 };

describe('the summaries of a session through the composition', () => {
  test('writes both from their own lines, with the lease of the function, and stores them under the lease it was given', async () => {
    const { post, rpcs, requests } = setup();
    const response = await post(BODY);
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ status: 'ready' });
    expect(rpcs.map((call) => call.fn).sort()).toStrictEqual([
      'claim_session_summary',
      'finish_session_summary',
      'session_summary_lines',
      'session_summary_lines',
    ]);
    expect(rpcs[0]).toStrictEqual({
      fn: 'claim_session_summary',
      args: { p_campaign: CAMPAIGN, p_number: 3, p_lease_seconds: 150, p_retry: false },
    });
    expect(
      rpcs.filter((call) => call.fn === 'session_summary_lines').map((call) => call.args),
    ).toStrictEqual([
      { p_campaign: CAMPAIGN, p_from: 5, p_to: 40, p_reader: 'group' },
      { p_campaign: CAMPAIGN, p_from: 5, p_to: 40, p_reader: 'gm' },
    ]);
    expect(rpcs.at(-1)).toStrictEqual({
      fn: 'finish_session_summary',
      args: {
        p_campaign: CAMPAIGN,
        p_number: 3,
        p_lease: LEASE,
        p_summary: 'Para el grupo.',
        p_summary_gm: 'Para el máster.',
      },
    });
    expect(requests).toHaveLength(2);
  });

  test('the text sent for the group has no secret, and the one for the game master has it', async () => {
    const { post, requests } = setup();
    await post(BODY);
    const forGroup = requests.find((request) =>
      request.system.includes('You write for the players'),
    );
    const forGm = requests.find((request) =>
      request.system.includes('You write for the game master'),
    );
    expect(forGroup?.user).toBe('# The session\n"Máster narra: Llegáis a la posada."');
    expect(forGm?.user).toBe(
      '# The session\n"Máster narra: Llegáis a la posada."\n"Máster narra: El posadero es el espía."',
    );
  });

  test('uses the model made for the summaries when there is one, and the text one when there is not', async () => {
    const own = setup({ summaryText: true });
    await own.post(BODY);
    expect(own.ownRequests).toHaveLength(2);
    expect(own.requests).toHaveLength(0);
    const shared = setup();
    await shared.post(BODY);
    expect(shared.ownRequests).toHaveLength(0);
    expect(shared.requests).toHaveLength(2);
  });

  test('asks again a failed one only when the body says so', async () => {
    const { post, rpcs } = setup({ claim: { status: 'settled' } });
    expect(await (await post({ ...BODY, retry: true })).json()).toStrictEqual({
      status: 'settled',
    });
    expect(rpcs[0]?.args).toMatchObject({ p_retry: true });
  });

  test('is booked and settled as a tool of the campaign for the person who asked, under the caps', async () => {
    const { post, reserver, telemetry } = setup();
    await post(BODY);
    expect(reserver.bookings).toHaveLength(2);
    expect(telemetry.events).toMatchObject([
      { kind: 'ai_call', task: 'summary' },
      { kind: 'ai_call', task: 'summary' },
    ]);
    for (const booking of reserver.bookings) {
      expect(booking).toMatchObject({
        userId: GM,
        campaignId: CAMPAIGN,
        microusd: SUMMARY_ESTIMATE_MICROUSD,
        settled: { userId: GM, campaignId: CAMPAIGN, role: 'tool', model: PRICED },
      });
      expect(booking.settled?.costMicrousd).toBeGreaterThan(0);
      expect(booking.settled?.durationMs).toBeGreaterThanOrEqual(0);
    }
  });

  test('past the daily cap it makes no call and says failed with the cap', async () => {
    const { post, requests, rpcs } = setup({ dailySpent: DEFAULT_LIMITS.dailyPerPersonMicrousd });
    expect(await (await post(BODY)).json()).toStrictEqual({
      status: 'failed',
      reason: 'out_of_budget',
      scope: 'daily',
    });
    expect(requests).toHaveLength(0);
    expect(rpcs.at(-1)).toStrictEqual({
      fn: 'fail_session_summary',
      args: { p_campaign: CAMPAIGN, p_number: 3, p_lease: LEASE, p_error: 'out_of_budget' },
    });
  });

  test('past the monthly cap too', async () => {
    const { post } = setup({ monthlySpent: DEFAULT_LIMITS.monthlyTotalMicrousd });
    expect(await (await post(BODY)).json()).toStrictEqual({
      status: 'failed',
      reason: 'out_of_budget',
      scope: 'monthly',
    });
  });

  test('with no model wired it fails as not configured and asks for nothing', async () => {
    const { post, requests, rpcs } = setup({ configured: false });
    expect(await (await post(BODY)).json()).toStrictEqual({
      status: 'failed',
      reason: 'not_configured',
    });
    expect(requests).toHaveLength(0);
    expect(rpcs.map((call) => call.fn)).toStrictEqual([
      'claim_session_summary',
      'fail_session_summary',
    ]);
  });

  test('a record that cannot be read fails it as unavailable and is logged with a fixed code', async () => {
    const { post, logs } = setup({ linesFail: true });
    expect(await (await post(BODY)).json()).toStrictEqual({
      status: 'failed',
      reason: 'unavailable',
    });
    expect(logs).toStrictEqual(['summary_threw']);
  });

  test('a player, or someone outside, is not found, and nothing is claimed', async () => {
    for (const role of ['player', null] as const) {
      const { post, rpcs } = setup({ role });
      const response = await post(BODY);
      expect(response.status).toBe(404);
      expect(await response.json()).toStrictEqual({ error: 'not_found' });
      expect(rpcs).toStrictEqual([]);
    }
  });

  test('a session that does not exist is not found', async () => {
    const { post } = setup({ claim: { status: 'missing' } });
    expect((await post(BODY)).status).toBe(404);
  });

  test('a body that is not a request is refused', async () => {
    const { post, rpcs } = setup();
    const response = await post({ action: 'summarise-session', campaignId: CAMPAIGN, number: 0 });
    expect(response.status).toBe(400);
    expect(rpcs).toStrictEqual([]);
  });

  test('a summary written by hand meanwhile is told, and the texts are not stored', async () => {
    const { post } = setup({ finish: null });
    expect(await (await post(BODY)).json()).toStrictEqual({ status: 'by_hand' });
  });
});
