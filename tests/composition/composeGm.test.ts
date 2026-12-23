import { describe, expect, test } from 'vitest';
import type { GameMasterAI } from '../../src/application/ai/GameMasterAI';
import { composeGm, type GmCompositionDeps } from '../../src/composition/composeGm';
import { PRICES } from '../../src/domain/ai/CostLedger';
import type { AuthApi } from '../../src/server/auth';
import { silentTelemetry } from '../../src/server/telemetry/Telemetry';
import { createFakeSpendReserver } from '../fakes/fakeSpendReserver';
import { noCreatures, noText } from '../server/ai/noDossier';

const JWT = 'aaa.bbb.ccc';
const ORIGIN = 'https://app.example';
const TURN = {
  campaignId: '11111111-1111-4111-8111-111111111111',
  boardId: '22222222-2222-4222-8222-222222222222',
};

type Setup = { role?: string; authStatus?: number; proposal?: unknown };

function setup(options: Setup = {}) {
  const tables: string[] = [];
  const jwts: string[] = [];
  const logs: string[] = [];
  const gm: GameMasterAI = {
    takeTurn: async () => {
      throw new Error('the model must not be asked');
    },
  };
  const rows: Record<string, unknown> = {
    campaign_members: options.role === undefined ? null : { role: options.role },
    gm_proposals: options.proposal ?? null,
  };
  const chainOf = (table: string) => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: async () => ({ data: rows[table] ?? null, error: null }),
    };
    return chain;
  };
  const deps: GmCompositionDeps = {
    admin: {
      from(table: string) {
        tables.push(table);
        return chainOf(table);
      },
      rpc: async () => ({ data: true, error: null }),
    } as unknown as GmCompositionDeps['admin'],
    gm,
    text: noText,
    creatures: noCreatures,
    profiles: { load: async () => null },
    scenes: { load: async () => ({ blocks: [], speakerIds: [], gmMode: 'ia' as const }) },
    companionScenes: { load: async () => null },
    reserver: createFakeSpendReserver(),
    prices: PRICES,
    log: (code) => logs.push(code),
    telemetry: silentTelemetry,
    authApiFor(jwt): AuthApi {
      jwts.push(jwt);
      return {
        getUser: async () =>
          options.authStatus === undefined
            ? { data: { user: { id: 'user-1' } }, error: null }
            : { data: { user: null }, error: { status: options.authStatus } },
      };
    },
    allowedOrigin: ORIGIN,
    leaseSeconds: 150,
    ambientScripts: [],
    modelConfigured: true,
  };
  const handle = composeGm(deps);
  const post = (body: unknown, token: string | null = JWT) =>
    handle(
      new Request('http://gm.local/', {
        method: 'POST',
        headers: token === null ? {} : { Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      }),
    );
  return { handle, post, tables, jwts, logs };
}

describe('the composed gm handler', () => {
  test('answers the preflight with the allowed origin', async () => {
    const { handle } = setup();
    const response = await handle(new Request('http://gm.local/', { method: 'OPTIONS' }));
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
  });

  test('asks Auth as the person whose JWT it is, and refuses a session Auth does not know', async () => {
    const { post, jwts } = setup({ authStatus: 401 });
    const response = await post(TURN);
    expect(response.status).toBe(401);
    expect(jwts).toStrictEqual([JWT]);
  });

  test('refuses a body that is not a turn request before it reads anything', async () => {
    const { post, tables } = setup();
    const response = await post({});
    expect(response.status).toBe(400);
    expect(await response.json()).toStrictEqual({ error: 'invalid_request' });
    expect(tables).toStrictEqual([]);
  });

  test('looks the role up through the admin client and keeps a player out of the turn', async () => {
    const { post, tables } = setup({ role: 'player' });
    const response = await post(TURN);
    expect(response.status).toBe(404);
    expect(await response.json()).toStrictEqual({ error: 'not_found' });
    expect(tables).toStrictEqual(['campaign_members']);
  });

  test('a person with no role gets the same not found', async () => {
    const { post } = setup();
    expect((await post(TURN)).status).toBe(404);
  });

  test('sends an approval of a proposal to its own handler, which keeps a player out', async () => {
    const { post, tables } = setup({ role: 'player' });
    const response = await post({
      action: 'approve_proposal',
      campaignId: TURN.campaignId,
      proposalId: '33333333-3333-4333-8333-333333333333',
    });
    expect(response.status).toBe(404);
    expect(await response.json()).toStrictEqual({ error: 'not_found' });
    expect(tables).toStrictEqual(['campaign_members']);
  });

  test('runs the calls of an approved proposal through the tool runner of the table', async () => {
    const proposalId = '33333333-3333-4333-8333-333333333333';
    const { post } = setup({
      role: 'gm',
      proposal: {
        id: proposalId,
        campaign_id: TURN.campaignId,
        board_id: TURN.boardId,
        requested_by: 'user-1',
        input: null,
        blocks: [],
        calls: [{ id: 'm1', name: 'move_token', args: { tokenId: 't1', x: 1, y: 2 } }],
        names: {},
        status: 'pending',
        created_at: '2027-04-10T10:00:00+00:00',
        decided_at: null,
      },
    });
    const response = await post({
      action: 'approve_proposal',
      campaignId: TURN.campaignId,
      proposalId,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toMatchObject({
      tools: [{ id: 'm1', name: 'move_token', ok: false, code: 'board_not_found' }],
    });
  });
});
