import { describe, expect, test } from 'vitest';
import { mapToJson } from '../../../src/application/board/generated/mapJson';
import type { DraftRequest } from '../../../src/application/campaign/dossier/CampaignWriter';
import { compactDossier } from '../../../src/domain/campaign/dossier/parseDossier';
import { createSupabaseCampaignWriter } from '../../../src/infrastructure/supabase/supabaseCampaignWriter';
import type { SupabaseGmApi } from '../../../src/infrastructure/supabase/supabaseGm';
import { mapOf } from '../../application/board/generated/generatedMapFixtures';
import { asJson, makeDossier } from '../../domain/campaign/dossier/dossierFixtures';

type Reply = { data?: unknown; error?: unknown } | { throws: unknown };

function fakeApi(reply: Reply) {
  const calls: { name: string; body: object }[] = [];
  const api: SupabaseGmApi = {
    functions: {
      async invoke(name, options) {
        calls.push({ name, body: options.body });
        if ('throws' in reply) throw reply.throws;
        return { data: reply.data ?? null, error: reply.error ?? null };
      },
    },
  };
  return { writer: createSupabaseCampaignWriter(api), calls };
}

const httpError = (body: unknown) => ({
  name: 'FunctionsHttpError',
  context: { json: async () => body },
});

const REQUEST: DraftRequest = {
  campaignId: 'c',
  request: 'Un pantano.',
  players: { count: 2, levels: [1, 3] },
};

describe('draft', () => {
  test('calls gm with the draft action, the campaign, the request and the party, and nothing else', async () => {
    const { writer, calls } = fakeApi({ data: { dossier: makeDossier() } });
    await writer.draft({
      ...REQUEST,
      profileId: 'otro',
      tableSettings: { lines: [] },
    } as never);
    expect(calls).toStrictEqual([
      {
        name: 'gm',
        body: {
          action: 'draft-dossier',
          campaignId: 'c',
          request: 'Un pantano.',
          players: { count: 2, levels: [1, 3] },
        },
      },
    ]);
  });

  test('sends the dossier to complete as it is stored, without the links that hold nothing', async () => {
    const { writer, calls } = fakeApi({ data: { dossier: makeDossier() } });
    await writer.draft({ ...REQUEST, dossier: makeDossier() });
    expect(calls[0]?.body).toStrictEqual({
      action: 'draft-dossier',
      ...REQUEST,
      dossier: compactDossier(makeDossier()),
    });
  });

  test('gives the dossier the function answered, read through the limits of the dossier', async () => {
    const { writer } = fakeApi({
      data: { dossier: { ...makeDossier(), title: '  La mina  ', extra: 1 } },
    });
    expect(await writer.draft(REQUEST)).toStrictEqual({
      ok: true,
      value: makeDossier({ title: 'La mina' }),
    });
  });

  test('does not trust an answer that is not a dossier', async () => {
    const tooLong = { ...asJson(), title: 'x'.repeat(81) };
    for (const data of [null, {}, { dossier: null }, { dossier: tooLong }, makeDossier()]) {
      expect(await fakeApi({ data }).writer.draft(REQUEST)).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test.each([
    'invalid_request',
    'not_found',
    'out_of_budget',
    'unavailable',
    'invalid_reply',
    'timeout',
    'invalid_draft',
  ])('reads the code %s of the function', async (code) => {
    const { writer } = fakeApi({ error: httpError({ error: code }) });
    expect(await writer.draft(REQUEST)).toStrictEqual({ ok: false, error: code });
  });

  test('keeps the spend cap the function hit', async () => {
    for (const scope of ['daily', 'monthly']) {
      const { writer } = fakeApi({ error: httpError({ error: 'out_of_budget', scope }) });
      expect(await writer.draft(REQUEST)).toStrictEqual({
        ok: false,
        error: 'out_of_budget',
        scope,
      });
    }
  });

  test('does not read anything else the function says', async () => {
    for (const error of ['human_gm', 'unauthorized']) {
      const { writer } = fakeApi({ error: httpError({ error, scope: 'daily' }) });
      expect(await writer.draft(REQUEST)).toStrictEqual({ ok: false, error: 'unknown' });
    }
  });

  test('a request that never arrived is network, whether it is returned or thrown', async () => {
    const returned = fakeApi({ error: { name: 'FunctionsFetchError' } });
    expect(await returned.writer.draft(REQUEST)).toStrictEqual({ ok: false, error: 'network' });
    const thrown = fakeApi({ throws: new TypeError('offline') });
    expect(await thrown.writer.draft(REQUEST)).toStrictEqual({ ok: false, error: 'network' });
  });

  test('anything else that goes wrong is unknown', async () => {
    expect(await fakeApi({ error: new Error('x') }).writer.draft(REQUEST)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(await fakeApi({ throws: new Error('x') }).writer.draft(REQUEST)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('draftMap', () => {
  const MAP_REQUEST = { campaignId: 'c', request: 'Una cripta.' };
  const sent = () => JSON.parse(JSON.stringify(mapToJson(mapOf())));

  test('calls gm with the map action, the campaign and the request, and nothing else', async () => {
    const { writer, calls } = fakeApi({ data: { map: sent() } });
    await writer.draftMap({ ...MAP_REQUEST, players: { count: 1, levels: [1] } } as never);
    expect(calls).toStrictEqual([
      { name: 'gm', body: { action: 'draft-map', campaignId: 'c', request: 'Una cripta.' } },
    ]);
  });

  test('says so when the map may have traps and secrets, and says nothing when it may not', async () => {
    const { writer, calls } = fakeApi({ data: { map: sent() } });
    await writer.draftMap({ ...MAP_REQUEST, secrets: true });
    await writer.draftMap({ ...MAP_REQUEST, secrets: false });
    expect(calls.map((call) => call.body)).toStrictEqual([
      { action: 'draft-map', campaignId: 'c', request: 'Una cripta.', secrets: true },
      { action: 'draft-map', campaignId: 'c', request: 'Una cripta.' },
    ]);
  });

  test('gives the map the function answered, read again with the rules of every map', async () => {
    const { writer } = fakeApi({ data: { map: sent() } });
    expect(await writer.draftMap(MAP_REQUEST)).toStrictEqual({ ok: true, value: mapOf() });
  });

  test('does not trust an answer that is not a map', async () => {
    const broken = { ...sent(), name: '  ' };
    for (const data of [null, {}, { map: null }, { map: broken }, sent()]) {
      expect(await fakeApi({ data }).writer.draftMap(MAP_REQUEST)).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test.each([
    'invalid_request',
    'not_found',
    'out_of_budget',
    'unavailable',
    'invalid_reply',
    'timeout',
    'invalid_draft',
  ])('reads the code %s of the function', async (code) => {
    const { writer } = fakeApi({ error: httpError({ error: code }) });
    expect(await writer.draftMap(MAP_REQUEST)).toStrictEqual({ ok: false, error: code });
  });

  test('keeps the spend cap the function hit', async () => {
    const { writer } = fakeApi({ error: httpError({ error: 'out_of_budget', scope: 'monthly' }) });
    expect(await writer.draftMap(MAP_REQUEST)).toStrictEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'monthly',
    });
  });

  test('a request that never arrived is network, and anything else that goes wrong is unknown', async () => {
    expect(
      await fakeApi({ throws: new TypeError('offline') }).writer.draftMap(MAP_REQUEST),
    ).toStrictEqual({ ok: false, error: 'network' });
    expect(await fakeApi({ throws: new Error('x') }).writer.draftMap(MAP_REQUEST)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});
