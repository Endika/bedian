import { describe, expect, test } from 'vitest';
import type { GameMasterAI, GameMasterResult } from '../../src/application/ai/GameMasterAI';
import { packMap } from '../../src/application/board/mapCodec';
import { composeGm, type GmCompositionDeps } from '../../src/composition/composeGm';
import { PRICES } from '../../src/domain/ai/CostLedger';
import { silentTelemetry } from '../../src/server/telemetry/Telemetry';
import { openMap } from '../domain/board/moveFixtures';
import { createFakeSpendReserver } from '../fakes/fakeSpendReserver';
import { noCreatures, noText } from '../server/ai/noDossier';

const OWNER = 'd0000000-0000-4000-8000-000000000001';
const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const BOARD = 'b0000000-0000-4000-8000-000000000001';
const JWT = 'aaa.bbb.ccc';

const narration: GameMasterResult = {
  ok: true,
  turn: {
    narration: [{ kind: 'narration', text: 'La taberna os recibe con el fuego encendido.' }],
    toolCalls: [],
    usage: { inputTokens: 3, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0, model: 'm' },
  },
};

type Options = { role?: string; story?: { seq: number }[]; mode?: 'ia' | 'humano' };

function setup(options: Options = {}) {
  const rpcs: { fn: string; args: Record<string, unknown> }[] = [];
  const queries: { table: string; or?: string }[] = [];
  const done = <T>(data: T) => Promise.resolve({ data, error: null });
  const query = (table: string, one: unknown, many: unknown[] = []) => {
    const entry: { table: string; or?: string } = { table };
    queries.push(entry);
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      or: (filter: string) => {
        entry.or = filter;
        return chain;
      },
      limit: () => chain,
      maybeSingle: () => done(one),
      // biome-ignore lint/suspicious/noThenProperty: the fake stands for an awaitable query builder.
      then: (resolve: (value: unknown) => unknown) => resolve({ data: many, error: null }),
    };
    return chain;
  };
  const map = JSON.parse(JSON.stringify(packMap(openMap(8, 5))));
  const admin = {
    from(table: string) {
      if (table === 'campaign_members') return query(table, { role: options.role ?? 'gm' });
      if (table === 'campaigns') return query(table, { active_board_id: BOARD });
      if (table === 'game_events') return query(table, null, options.story ?? []);
      if (table === 'boards') {
        return query(table, {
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
        return { ...query(table, null), select: () => ({ eq: () => done([]) }) };
      }
      return query(table, null);
    },
    rpc(fn: string, args: Record<string, unknown>) {
      rpcs.push({ fn, args });
      return done({ seq: rpcs.length });
    },
  };
  const requests: unknown[] = [];
  const gm: GameMasterAI = {
    takeTurn: async (request) => {
      requests.push(request);
      return narration;
    },
  };
  const handle = composeGm({
    admin: admin as unknown as GmCompositionDeps['admin'],
    gm,
    text: noText,
    creatures: noCreatures,
    profiles: { load: async () => null },
    scenes: {
      load: async () => ({ blocks: [], speakerIds: [], gmMode: options.mode ?? ('ia' as const) }),
    },
    companionScenes: { load: async () => null },
    reserver: createFakeSpendReserver(),
    prices: { ...PRICES, models: { m: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } } },
    log: () => {},
    telemetry: silentTelemetry,
    authApiFor: () => ({
      getUser: async () => ({ data: { user: { id: OWNER } }, error: null }),
    }),
    allowedOrigin: 'https://app.example',
    leaseSeconds: 150,
    ambientScripts: [],
    modelConfigured: true,
  });
  const open = () =>
    handle(
      new Request('http://gm.local/', {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: JSON.stringify({ action: 'open', campaignId: CAMPAIGN }),
      }),
    );
  return { open, rpcs, queries, requests };
}

describe('the open action through the composition', () => {
  test('tells the opening and writes it as the AI game master', async () => {
    const { open, rpcs, queries, requests } = setup();
    const response = await open();
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ narrated: 1 });
    expect(requests).toHaveLength(1);
    expect(queries.find(({ table }) => table === 'game_events')?.or).toBe(
      'kind.in.(narration,speech),and(kind.eq.message,body->>style.in.(action,speech))',
    );
    const writes = rpcs.filter(({ fn }) => fn === 'append_game_event');
    expect(writes).toStrictEqual([
      {
        fn: 'append_game_event',
        args: {
          p_campaign: CAMPAIGN,
          p_actor_kind: 'ai_gm',
          p_actor_user: null,
          p_actor_seat: null,
          p_kind: 'narration',
          p_visibility: 'all',
          p_audience: null,
          p_body: { text: 'La taberna os recibe con el fuego encendido.' },
          p_request_key: `open:${CAMPAIGN}:0`,
        },
      },
    ]);
  });

  test('does nothing once the story has begun', async () => {
    const { open, rpcs, requests } = setup({ story: [{ seq: 1 }] });
    const response = await open();
    expect(response.status).toBe(409);
    expect(await response.json()).toStrictEqual({ error: 'already_begun' });
    expect(requests).toStrictEqual([]);
    expect(rpcs).toStrictEqual([]);
  });

  test('keeps out anybody but the game master', async () => {
    const { open, requests } = setup({ role: 'player' });
    const response = await open();
    expect(response.status).toBe(404);
    expect(await response.json()).toStrictEqual({ error: 'not_found' });
    expect(requests).toStrictEqual([]);
  });

  test('leaves a table run by a person alone', async () => {
    const { open, requests } = setup({ mode: 'humano' });
    const response = await open();
    expect(response.status).toBe(409);
    expect(await response.json()).toStrictEqual({ error: 'human_gm' });
    expect(requests).toStrictEqual([]);
  });
});
