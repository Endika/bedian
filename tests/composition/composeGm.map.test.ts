import { describe, expect, test } from 'vitest';
import { mapFromJson } from '../../src/application/board/generated/mapJson';
import { composeGm, type GmCompositionDeps } from '../../src/composition/composeGm';
import { PRICES } from '../../src/domain/ai/CostLedger';
import { DEFAULT_LIMITS } from '../../src/server/ai/budget';
import { RAW_PLAN } from '../domain/board/plan/planFixtures';
import { createFakeSpendReserver } from '../fakes/fakeSpendReserver';
import { createFakeTelemetry } from '../fakes/fakeTelemetry';
import { createScriptedTextModel, SCRIPTED_USAGE, type TextStep } from '../fakes/scriptedTextModel';

const JWT = 'aaa.bbb.ccc';
const CAMPAIGN = '11111111-1111-4111-8111-111111111111';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const BODY = { action: 'draft-map', campaignId: CAMPAIGN, request: 'Una cripta.' };
const PRICED = 'eu.anthropic.claude-sonnet-4-6';

function setup(
  script: readonly TextStep[],
  role: string | null = 'gm',
  reserver = createFakeSpendReserver(),
) {
  const model = createScriptedTextModel(script);
  const chain = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: async () => ({
      data:
        role === null
          ? null
          : {
              role,
              profile_id: 'srd-5.2',
              play_mode: 'normal',
              gm_mode: 'ia',
              lines: ['arañas'],
              veils: [],
              romance: false,
              distance_unit: 'm',
              reply_length: 'breve',
              bar_colors: ['#c93c3c', '#3f9d57', '#3b78d4'],
            },
      error: null,
    }),
  };
  const telemetry = createFakeTelemetry();
  const deps: GmCompositionDeps = {
    admin: { from: () => chain } as unknown as GmCompositionDeps['admin'],
    gm: {
      takeTurn: async () => {
        throw new Error('the game master must not be asked');
      },
    },
    text: {
      complete: async (request) => {
        const answer = await model.complete(request);
        return answer.ok ? { ...answer, usage: { ...SCRIPTED_USAGE, model: PRICED } } : answer;
      },
    },
    creatures: {
      load: async () => {
        throw new Error('a map needs no creatures');
      },
    },
    profiles: { load: async () => null },
    scenes: { load: async () => null },
    companionScenes: { load: async () => null },
    reserver,
    prices: PRICES,
    log: () => {},
    telemetry,
    authApiFor: () => ({
      getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }),
    }),
    allowedOrigin: 'https://app.example',
    leaseSeconds: 150,
    ambientScripts: [],
    modelConfigured: true,
  };
  const handle = composeGm(deps);
  const post = (body: unknown) =>
    handle(
      new Request('http://gm.local/', {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: JSON.stringify(body),
      }),
    );
  return { post, model, reserver, telemetry };
}

describe('a map through the composition', () => {
  test('is drawn from the plan the model wrote, with every id a UUID, and booked and settled as a tool of the campaign', async () => {
    const { post, model, reserver, telemetry } = setup([JSON.stringify(RAW_PLAN)]);
    const response = await post(BODY);
    expect(response.status).toBe(200);
    const { map } = await response.json();
    const read = mapFromJson(map);
    expect(read?.name).toBe('Cripta del pantano');
    expect([read?.map.width, read?.map.height]).toStrictEqual([20, 8]);
    const ids = [...(read?.map.zones ?? []), ...(read?.map.lights ?? [])].map((item) => item.id);
    expect(ids).toHaveLength(5);
    expect(ids.every((id) => UUID.test(id))).toBe(true);
    expect(model.requests).toHaveLength(1);
    expect(model.requests[0]?.user).toContain('"Una cripta."');
    expect(model.requests[0]?.user).toContain('- "arañas"');
    expect(reserver.bookings).toHaveLength(1);
    expect(reserver.bookings[0]).toMatchObject({
      userId: 'user-1',
      campaignId: CAMPAIGN,
      settled: { userId: 'user-1', campaignId: CAMPAIGN, role: 'tool' },
    });
    expect(telemetry.events).toMatchObject([
      { kind: 'ai_call', task: 'map', costMicrousd: reserver.bookings[0]?.settled?.costMicrousd },
    ]);
  });

  test('is retried once and then refused as an invalid draft', async () => {
    const { post, model, reserver } = setup(['nada', 'nada']);
    const response = await post(BODY);
    expect(response.status).toBe(502);
    expect(await response.json()).toStrictEqual({ error: 'invalid_draft' });
    expect(model.requests).toHaveLength(2);
    expect(reserver.bookings).toHaveLength(2);
  });

  test('is not found for somebody who is not the game master, and the model is not asked', async () => {
    const { post, model } = setup([JSON.stringify(RAW_PLAN)], 'player');
    const response = await post(BODY);
    expect(response.status).toBe(404);
    expect(await response.json()).toStrictEqual({ error: 'not_found' });
    expect(model.requests).toStrictEqual([]);
  });

  test('is invalid with a body the map does not read', async () => {
    const { post } = setup([JSON.stringify(RAW_PLAN)]);
    const response = await post({ ...BODY, request: '' });
    expect(response.status).toBe(400);
    expect(await response.json()).toStrictEqual({ error: 'invalid_request' });
  });

  test('says which cap it ran into when the spend is over it', async () => {
    const { post, model } = setup(
      [JSON.stringify(RAW_PLAN)],
      'gm',
      createFakeSpendReserver({ dailySpent: DEFAULT_LIMITS.dailyPerPersonMicrousd }),
    );
    const response = await post(BODY);
    expect(response.status).toBe(429);
    expect(await response.json()).toStrictEqual({ error: 'out_of_budget', scope: 'daily' });
    expect(model.requests).toStrictEqual([]);
  });
});
