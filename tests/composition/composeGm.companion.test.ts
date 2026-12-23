import { describe, expect, test } from 'vitest';
import { composeGm, type GmCompositionDeps } from '../../src/composition/composeGm';
import { PRICES } from '../../src/domain/ai/CostLedger';
import { DEFAULT_LIMITS } from '../../src/server/ai/budget';
import { COMPANION_ID, RAW_CLERIC } from '../application/campaign/companion/companionFixtures';
import { profile } from '../application/character/wizard/wizardHarness';
import { createFakeSpendReserver } from '../fakes/fakeSpendReserver';
import { createFakeTelemetry } from '../fakes/fakeTelemetry';
import { createScriptedTextModel, SCRIPTED_USAGE, type TextStep } from '../fakes/scriptedTextModel';

const JWT = 'aaa.bbb.ccc';
const CAMPAIGN = '11111111-1111-4111-8111-111111111111';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const PRICED = 'eu.anthropic.claude-sonnet-4-6';
const BODY = {
  action: 'draft-companion',
  campaignId: CAMPAIGN,
  concept: 'Una clériga gruñona que odia los barcos.',
  level: 3,
};
const CAMPAIGN_ROW = {
  profile_id: 'srd-5.2',
  play_mode: 'normal',
  gm_mode: 'ia',
  lines: ['arañas'],
  veils: [],
  romance: false,
  distance_unit: 'm',
  reply_length: 'breve',
  bar_colors: ['#c93c3c', '#3f9d57', '#3b78d4'],
};

function setup(
  script: readonly TextStep[],
  role: string | null = 'gm',
  reserver = createFakeSpendReserver(),
) {
  const model = createScriptedTextModel(script);
  const loaded: string[] = [];
  const chain = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: async () => ({
      data: role === null ? null : { role, ...CAMPAIGN_ROW },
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
    creatures: { load: async () => null },
    profiles: {
      load: async (profileId) => {
        loaded.push(profileId);
        return profile;
      },
    },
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
  return { post, model, reserver, loaded, telemetry };
}

describe('a companion through the composition', () => {
  test('is built from what the model chose, with a UUID for a character, and booked and settled as a tool of the campaign', async () => {
    const { post, model, reserver, loaded, telemetry } = setup([JSON.stringify(RAW_CLERIC)]);
    const response = await post(BODY);
    expect(response.status).toBe(200);
    const { companion } = await response.json();
    expect(companion.character.id).toMatch(UUID);
    expect(companion.character.id).not.toBe(COMPANION_ID);
    expect(companion.character.data.name).toBe('Brunilda');
    expect(companion.character.data.classes[0]).toMatchObject({ classId: 'cleric', level: 3 });
    expect(companion.personality.fears).toBe('El mar abierto.');
    expect(loaded).toStrictEqual(['srd-5.2']);
    expect(model.requests).toHaveLength(1);
    expect(model.requests[0]?.user).toContain('"Una clériga gruñona que odia los barcos."');
    expect(model.requests[0]?.user).toContain('- "arañas"');
    expect(reserver.bookings).toHaveLength(1);
    expect(reserver.bookings[0]).toMatchObject({
      userId: 'user-1',
      campaignId: CAMPAIGN,
      settled: { userId: 'user-1', campaignId: CAMPAIGN, role: 'tool' },
    });
    expect(telemetry.events).toMatchObject([
      {
        kind: 'ai_call',
        task: 'companion_draft',
        costMicrousd: reserver.bookings[0]?.settled?.costMicrousd,
      },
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
    const { post, model } = setup([JSON.stringify(RAW_CLERIC)], 'player');
    const response = await post(BODY);
    expect(response.status).toBe(404);
    expect(model.requests).toStrictEqual([]);
  });

  test('is invalid with a level the sheet does not have', async () => {
    const { post, model } = setup([JSON.stringify(RAW_CLERIC)]);
    const response = await post({ ...BODY, level: 21 });
    expect(response.status).toBe(400);
    expect(await response.json()).toStrictEqual({ error: 'invalid_request' });
    expect(model.requests).toStrictEqual([]);
  });

  test('says which cap it ran into when the spend is over it', async () => {
    const reserver = createFakeSpendReserver({
      dailySpent: DEFAULT_LIMITS.dailyPerPersonMicrousd,
    });
    const { post, model } = setup([JSON.stringify(RAW_CLERIC)], 'gm', reserver);
    const response = await post(BODY);
    expect(response.status).toBe(429);
    expect(await response.json()).toStrictEqual({ error: 'out_of_budget', scope: 'daily' });
    expect(model.requests).toStrictEqual([]);
  });

  test('is not what the dossier action asks for', async () => {
    const { post, model } = setup([JSON.stringify(RAW_CLERIC)]);
    const response = await post({ ...BODY, action: 'draft-dossier' });
    expect(response.status).toBe(400);
    expect(model.requests).toStrictEqual([]);
  });
});
