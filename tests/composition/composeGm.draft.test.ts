import { describe, expect, test } from 'vitest';
import { composeGm, type GmCompositionDeps } from '../../src/composition/composeGm';
import { PRICES } from '../../src/domain/ai/CostLedger';
import { DEFAULT_LIMITS } from '../../src/server/ai/budget';
import { asText, CREATURES, draft } from '../application/ai/dossierFixtures';
import { asJson } from '../domain/campaign/dossier/dossierFixtures';
import { createFakeSpendReserver } from '../fakes/fakeSpendReserver';
import { createFakeTelemetry } from '../fakes/fakeTelemetry';
import { createScriptedTextModel, SCRIPTED_USAGE, type TextStep } from '../fakes/scriptedTextModel';

const JWT = 'aaa.bbb.ccc';
const CAMPAIGN = '11111111-1111-4111-8111-111111111111';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const BODY = {
  action: 'draft-dossier',
  campaignId: CAMPAIGN,
  request: 'Un pantano.',
  players: { count: 1, levels: [1] },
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
  const profiles: string[] = [];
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
    creatures: {
      load: async (profileId) => {
        profiles.push(profileId);
        return CREATURES;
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
  const postRaw = (body: string) =>
    handle(
      new Request('http://gm.local/', {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body,
      }),
    );
  const post = (body: unknown) => postRaw(JSON.stringify(body));
  return { post, postRaw, model, reserver, profiles, telemetry };
}

const PRICED = 'eu.anthropic.claude-sonnet-4-6';

describe('a dossier through the composition', () => {
  test('is drafted by the model, with every id a UUID, and booked and settled as a tool of the campaign', async () => {
    const json = asJson(draft());
    for (const section of ['scenes', 'places', 'npcs', 'encounters', 'treasures', 'secrets']) {
      (json[section] as Record<string, unknown>[]).forEach((item, index) => {
        item.id = `${section}-${index}`;
      });
    }
    const { post, model, reserver, profiles, telemetry } = setup([asText(json)]);
    const response = await post(BODY);
    expect(response.status).toBe(200);
    const { dossier } = await response.json();
    expect(dossier.title).toBe(draft().title);
    const ids = Object.values(dossier)
      .filter(Array.isArray)
      .flatMap((items) => (items as { id: string }[]).map((item) => item.id));
    expect(ids).toHaveLength(8);
    expect(ids.every((id) => UUID.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(8);
    expect(model.requests).toHaveLength(1);
    expect(model.requests[0]?.user).toContain('"Un pantano."');
    expect(model.requests[0]?.user).toContain('- "arañas"');
    expect(profiles).toStrictEqual(['srd-5.2']);
    expect(reserver.bookings).toHaveLength(1);
    expect(reserver.bookings[0]).toMatchObject({
      userId: 'user-1',
      campaignId: CAMPAIGN,
      settled: { userId: 'user-1', campaignId: CAMPAIGN, role: 'tool' },
    });
    expect(telemetry.events).toMatchObject([
      {
        kind: 'ai_call',
        task: 'dossier',
        costMicrousd: reserver.bookings[0]?.settled?.costMicrousd,
      },
    ]);
  });

  test('is written for the table and the profile of the campaign, not for what the body says', async () => {
    const { post, model, profiles } = setup([asText(draft())]);
    await post({
      ...BODY,
      profileId: 'otro',
      tableSettings: {
        playMode: 'heroe',
        gmMode: 'ia',
        lines: ['dragones'],
        veils: [],
        romance: true,
      },
    });
    expect(profiles).toStrictEqual(['srd-5.2']);
    expect(model.requests[0]?.user).toContain('- "arañas"');
    expect(model.requests[0]?.user).not.toContain('dragones');
  });

  test('is completed when one comes with the request, and what it says stays the same', async () => {
    const mine = { ...draft(), premise: '' };
    const { post, model } = setup([asText({ title: 'Otro', premise: 'Una mina abierta.' })]);
    const response = await post({ ...BODY, request: '', dossier: mine });
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({
      dossier: { ...mine, premise: 'Una mina abierta.' },
    });
    expect(model.requests[0]?.user).toContain('- the dossier: premise');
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
    const { post, model } = setup([asText(draft())], 'player');
    const response = await post(BODY);
    expect(response.status).toBe(404);
    expect(await response.json()).toStrictEqual({ error: 'not_found' });
    expect(model.requests).toStrictEqual([]);
  });

  test('is invalid with a body the dossier does not read', async () => {
    const { post } = setup([asText(draft())]);
    const response = await post({ ...BODY, request: '' });
    expect(response.status).toBe(400);
    expect(await response.json()).toStrictEqual({ error: 'invalid_request' });
  });

  test.each([
    ['null', 'null'],
    ['a list', '[]'],
    ['text that is not JSON', '{nope'],
  ])('is invalid with a body that is %s', async (_name, raw) => {
    const { postRaw, model } = setup([asText(draft())]);
    const response = await postRaw(raw);
    expect(response.status).toBe(400);
    expect(await response.json()).toStrictEqual({ error: 'invalid_request' });
    expect(model.requests).toStrictEqual([]);
  });

  test('says which cap it ran into when the spend is over it', async () => {
    const reserver = createFakeSpendReserver({
      dailySpent: DEFAULT_LIMITS.dailyPerPersonMicrousd,
    });
    const { post, model } = setup([asText(draft())], 'gm', reserver);
    const response = await post(BODY);
    expect(response.status).toBe(429);
    expect(await response.json()).toStrictEqual({ error: 'out_of_budget', scope: 'daily' });
    expect(model.requests).toStrictEqual([]);
  });

  test('is only asked for by its own action: any other body is a turn', async () => {
    const { post, model } = setup([asText(draft())]);
    const response = await post({ ...BODY, action: 'something-else' });
    expect(response.status).toBe(400);
    expect(model.requests).toStrictEqual([]);
  });
});
