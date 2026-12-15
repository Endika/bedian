import { describe, expect, test } from 'vitest';
import type { GameMasterAI } from '../../src/application/ai/GameMasterAI';
import { composeGm, type GmCompositionDeps } from '../../src/composition/composeGm';
import { PRICES } from '../../src/domain/ai/CostLedger';
import type { AuthApi } from '../../src/server/auth';
import { createFakeSpendReserver } from '../fakes/fakeSpendReserver';
import { noCreatures, noText } from '../server/ai/noDossier';

const JWT = 'aaa.bbb.ccc';
const ORIGIN = 'https://app.example';
const TURN = {
  campaignId: '11111111-1111-4111-8111-111111111111',
  boardId: '22222222-2222-4222-8222-222222222222',
};

function setup(options: { role?: string; authStatus?: number } = {}) {
  const tables: string[] = [];
  const jwts: string[] = [];
  const logs: string[] = [];
  const gm: GameMasterAI = {
    takeTurn: async () => {
      throw new Error('the model must not be asked');
    },
  };
  const chain = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: async () => ({
      data: options.role === undefined ? null : { role: options.role },
      error: null,
    }),
  };
  const deps: GmCompositionDeps = {
    admin: {
      from(table: string) {
        tables.push(table);
        return chain;
      },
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
});
