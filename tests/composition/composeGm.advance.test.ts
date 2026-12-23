import { describe, expect, test } from 'vitest';
import type { GameMasterAI, GameMasterResult } from '../../src/application/ai/GameMasterAI';
import { packMap } from '../../src/application/board/mapCodec';
import { composeGm, type GmCompositionDeps } from '../../src/composition/composeGm';
import { PRICES } from '../../src/domain/ai/CostLedger';
import { openMap } from '../domain/board/moveFixtures';
import { createFakeSpendReserver } from '../fakes/fakeSpendReserver';
import { createFakeTelemetry } from '../fakes/fakeTelemetry';
import { noCreatures, noText } from '../server/ai/noDossier';

const OWNER = 'd0000000-0000-4000-8000-000000000001';
const MEMBER = 'd0000000-0000-4000-8000-000000000002';
const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const BOARD = 'b0000000-0000-4000-8000-000000000001';
const TOKEN = 'a0000000-0000-4000-8000-000000000001';
const SEAT = 'e1000000-0000-4000-8000-000000000001';
const LEASE = 'f0000000-0000-4000-8000-0000000000aa';
const JWT = 'aaa.bbb.ccc';

const gmClaim = {
  step: 'gm',
  round: 1,
  lease_id: LEASE,
  attempt: 1,
  owner_id: OWNER,
  gm_mode: 'ia',
  answering_upto: 9,
};
const companionClaim = {
  step: 'companion',
  round: 1,
  lease_id: LEASE,
  attempt: 1,
  owner_id: OWNER,
  gm_mode: 'ia',
  seat_id: SEAT,
};

const rollCall = {
  id: 'r',
  name: 'request_roll',
  arguments: { characterId: 'ch1', dice: '1d20', reason: 'Sigilo' },
};

const answer = (over: Record<string, unknown>): GameMasterResult => ({
  ok: true,
  turn: {
    narration: [{ kind: 'narration', text: 'La puerta cruje.' }],
    toolCalls: [],
    usage: { inputTokens: 3, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0, model: 'm' },
    ...over,
  },
});

type Options = {
  claim: unknown;
  steps: GameMasterResult[];
  role?: string | null;
  after?: unknown;
  modelConfigured?: boolean;
};

function setup(options: Options) {
  const rpcs: { fn: string; args: Record<string, unknown> }[] = [];
  const done = <T>(data: T) => Promise.resolve({ data, error: null });
  const query = (one: unknown, many: unknown[] = []) => {
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      in: () => chain,
      lte: () => chain,
      order: () => chain,
      limit: () => chain,
      maybeSingle: () => done(one),
      // biome-ignore lint/suspicious/noThenProperty: the fake stands for an awaitable query builder.
      then: (resolve: (value: unknown) => unknown) => resolve({ data: many, error: null }),
    };
    return chain;
  };
  const map = JSON.parse(JSON.stringify(packMap(openMap(8, 5))));
  const token = {
    id: TOKEN,
    side: 'party',
    owner_id: MEMBER,
    character_id: null,
    x: 1,
    y: 1,
    size: 1,
    category: 'medium',
    label: 'Aldara',
    speed_feet: 30,
    light: null,
    visible_to_party: true,
    hidden: false,
  };
  const admin = {
    from(table: string) {
      if (table === 'campaign_members') {
        return query(options.role === null ? null : { role: options.role ?? 'player' });
      }
      if (table === 'campaigns') return query({ active_board_id: BOARD });
      if (table === 'seat_characters') return query({ character_id: 'ch1' });
      if (table === 'boards') {
        return query({
          id: BOARD,
          campaign_id: CAMPAIGN,
          version: 4,
          schema_version: 3,
          background_asset_id: null,
          board_secrets: { data: map },
          campaigns: { profile_id: 'srd-5.2' },
        });
      }
      if (table === 'tokens') {
        const chain = query(null, [token]);
        return { ...chain, select: () => ({ eq: () => done([token]) }) };
      }
      if (table === 'rolls') {
        return {
          ...query(null),
          insert: (roll: Record<string, unknown>) => ({
            select: () => ({
              single: () => done({ ...roll, id: 'roll-1', created_at: '2026-12-17T00:00:00Z' }),
            }),
          }),
        };
      }
      return query(null);
    },
    rpc(fn: string, args: Record<string, unknown>) {
      rpcs.push({ fn, args });
      if (fn === 'claim_turn_step') return done(options.claim);
      if (fn === 'finish_turn_step' || fn === 'fail_turn_step') {
        return done(options.after ?? { phase: 'companions', gm_step: null });
      }
      if (fn === 'board_apply_walks') return done(5);
      return done({ seq: rpcs.length });
    },
  };
  const queue = [...options.steps];
  const gm: GameMasterAI = { takeTurn: async () => queue.shift() as GameMasterResult };
  const telemetry = createFakeTelemetry();
  const handle = composeGm({
    admin: admin as unknown as GmCompositionDeps['admin'],
    gm,
    text: noText,
    creatures: noCreatures,
    profiles: { load: async () => null },
    scenes: {
      load: async () => ({ blocks: [], speakerIds: [TOKEN], gmMode: 'ia' as const }),
    },
    companionScenes: {
      load: async () => ({ blocks: [], tokenId: TOKEN, characterId: 'ch1' }),
    },
    reserver: createFakeSpendReserver(),
    prices: {
      ...PRICES,
      models: { m: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } },
    },
    log: () => {},
    telemetry,
    authApiFor: () => ({
      getUser: async () => ({ data: { user: { id: MEMBER } }, error: null }),
    }),
    allowedOrigin: 'https://app.example',
    leaseSeconds: 150,
    ambientScripts: [],
    modelConfigured: options.modelConfigured ?? true,
  });
  const advance = () =>
    handle(
      new Request('http://gm.local/', {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: JSON.stringify({ action: 'advance', campaignId: CAMPAIGN }),
      }),
    );
  return { advance, rpcs, telemetry };
}

describe('the advance action through the composition', () => {
  test('keeps out a person who is not in the campaign, before the round is touched', async () => {
    const { advance, rpcs } = setup({ claim: gmClaim, steps: [], role: null });
    const response = await advance();
    expect(response.status).toBe(404);
    expect(await response.json()).toStrictEqual({ error: 'not_found' });
    expect(rpcs).toStrictEqual([]);
  });

  test('takes the step with the lease of the function and says none when there is none', async () => {
    const { advance, rpcs } = setup({ claim: null, steps: [] });
    const response = await advance();
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ ran: 'none', next: 'idle' });
    expect(rpcs).toStrictEqual([
      { fn: 'claim_turn_step', args: { p_campaign: CAMPAIGN, p_lease_seconds: 150 } },
    ]);
  });

  test('plays the game master step for a player, and writes its roll and its lines as the AI game master', async () => {
    const { advance, rpcs } = setup({
      claim: gmClaim,
      steps: [
        answer({ toolCalls: [rollCall], narration: [] }),
        answer({ narration: [{ kind: 'narration', text: 'Lo logra.' }] }),
      ],
    });
    const response = await advance();
    expect(await response.json()).toStrictEqual({ ran: 'gm', next: 'run' });
    const roll = rpcs.find((call) => call.fn === 'append_game_event');
    expect(roll?.args).toMatchObject({
      p_campaign: CAMPAIGN,
      p_actor_kind: 'ai_gm',
      p_actor_user: null,
      p_actor_seat: null,
      p_kind: 'roll',
    });
    const finish = rpcs.find((call) => call.fn === 'finish_turn_step');
    expect(finish?.args).toStrictEqual({
      p_campaign: CAMPAIGN,
      p_lease: LEASE,
      p_proposal: null,
      p_events: [
        { actor_kind: 'ai_gm', kind: 'narration', visibility: 'all', body: { text: 'Lo logra.' } },
      ],
    });
  });

  test('walks the townsfolk of the board before the game master plays, once, and not in the step of a companion', async () => {
    const gm = setup({ claim: gmClaim, steps: [answer({})] });
    await gm.advance();
    const names = gm.rpcs.map(({ fn }) => fn);
    expect(names.filter((fn) => fn === 'board_apply_walks')).toHaveLength(1);
    expect(names.indexOf('board_apply_walks')).toBeLessThan(names.indexOf('finish_turn_step'));
    expect(gm.rpcs.find(({ fn }) => fn === 'board_apply_walks')?.args).toStrictEqual({
      p_board_id: BOARD,
      p_version: 4,
      p_moves: [],
      p_places: [],
      p_explored: expect.any(String),
      p_seen: [],
    });
    const companion = setup({ claim: companionClaim, steps: [answer({})] });
    await companion.advance();
    expect(companion.rpcs.map(({ fn }) => fn)).not.toContain('board_apply_walks');
  });

  test('plays a companion step with its roll and its lines under its own seat', async () => {
    const { advance, rpcs, telemetry } = setup({
      claim: companionClaim,
      steps: [
        answer({ toolCalls: [rollCall], narration: [] }),
        answer({ narration: [{ kind: 'speech', speakerId: TOKEN, text: 'Cuidado.' }] }),
      ],
      after: { phase: 'players', gm_step: null },
    });
    expect(await (await advance()).json()).toStrictEqual({ ran: 'companion', next: 'idle' });
    expect(telemetry.events[0]).toMatchObject({ kind: 'ai_call', task: 'companion' });
    expect(rpcs.find((call) => call.fn === 'append_game_event')?.args).toMatchObject({
      p_actor_kind: 'companion',
      p_actor_seat: SEAT,
      p_actor_user: null,
    });
    expect(rpcs.find((call) => call.fn === 'finish_turn_step')?.args).toMatchObject({
      p_events: [
        {
          actor_kind: 'companion',
          actor_seat_id: SEAT,
          kind: 'speech',
          visibility: 'all',
          body: { token_id: TOKEN, name: 'Aldara', text: 'Cuidado.' },
        },
      ],
    });
  });

  test('fails the step as not configured, for good, when no model is wired', async () => {
    const { advance, rpcs } = setup({
      claim: gmClaim,
      steps: [],
      modelConfigured: false,
      after: { phase: 'players', gm_step: null },
    });
    expect(await (await advance()).json()).toStrictEqual({ ran: 'gm', next: 'idle' });
    expect(rpcs.find((call) => call.fn === 'fail_turn_step')?.args).toMatchObject({
      p_error: 'not_configured',
      p_retryable: false,
    });
  });

  test('fails the step when the model is not there, and says to wait for the retry', async () => {
    const { advance, rpcs } = setup({
      claim: gmClaim,
      steps: [{ ok: false, error: 'unavailable' }],
      after: { phase: 'gm', gm_step: 'ai', retry_at: '2999-01-01T00:00:00+00:00' },
    });
    expect(await (await advance()).json()).toStrictEqual({ ran: 'gm', next: 'wait' });
    expect(rpcs.find((call) => call.fn === 'fail_turn_step')?.args).toStrictEqual({
      p_campaign: CAMPAIGN,
      p_lease: LEASE,
      p_error: 'unavailable',
      p_retryable: true,
    });
  });

  test('closes the turn of a combat with no model: it lets go of the lease and tries to pass the turn', async () => {
    const { advance, rpcs } = setup({
      claim: {
        ...gmClaim,
        combat: { combat_id: LEASE, round: 2, position: 3, kind: 'close' },
      },
      steps: [],
      modelConfigured: false,
    });
    expect(await (await advance()).json()).toStrictEqual({ ran: 'none', next: 'wait' });
    expect(rpcs.find((call) => call.fn === 'finish_turn_step')?.args).toStrictEqual({
      p_campaign: CAMPAIGN,
      p_lease: LEASE,
      p_proposal: null,
      p_events: [],
    });
    expect(rpcs.some((call) => call.fn === 'fail_turn_step')).toBe(false);
  });
});
