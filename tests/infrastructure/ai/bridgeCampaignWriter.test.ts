import { expect, test } from 'vitest';
import { mapToJson } from '../../../src/application/board/generated/mapJson';
import { createBridgeCampaignWriter } from '../../../src/infrastructure/ai/bridgeCampaignWriter';
import {
  BRIDGE_TOKEN_HEADER,
  BRIDGE_TOKEN_PATH,
} from '../../../src/infrastructure/ai/bridgeProtocol';
import { mapOf } from '../../application/board/generated/generatedMapFixtures';
import { makeDossier } from '../../domain/campaign/dossier/dossierFixtures';

const REQUEST = {
  campaignId: 'c',
  request: 'Un pantano.',
  players: { count: 1, levels: [1] },
};

function setup(answer: () => Response) {
  const calls: { input: string; init: RequestInit | undefined }[] = [];
  const writer = createBridgeCampaignWriter({
    url: 'http://127.0.0.1:9999',
    accessToken: async () => 'a.b.c',
    async fetch(input, init) {
      calls.push({ input, init });
      return input === BRIDGE_TOKEN_PATH ? new Response('the-token') : answer();
    },
  });
  return { writer, calls };
}

test('reads the token, then posts the draft to the bridge with the token and the JWT', async () => {
  const { writer, calls } = setup(() => Response.json({ dossier: makeDossier() }));
  expect(await writer.draft(REQUEST)).toStrictEqual({ ok: true, value: makeDossier() });
  expect(calls.map((call) => call.input)).toStrictEqual([
    BRIDGE_TOKEN_PATH,
    'http://127.0.0.1:9999',
  ]);
  expect(calls[1]?.init?.method).toBe('POST');
  expect(calls[1]?.init?.headers).toStrictEqual({
    'Content-Type': 'application/json',
    [BRIDGE_TOKEN_HEADER]: 'the-token',
    Authorization: 'Bearer a.b.c',
  });
  expect(JSON.parse(calls[1]?.init?.body as string)).toMatchObject({
    action: 'draft-dossier',
    campaignId: 'c',
  });
});

test('reads the refusals of the bridge as the function reads its own', async () => {
  const { writer } = setup(() => Response.json({ error: 'invalid_draft' }, { status: 502 }));
  expect(await writer.draft(REQUEST)).toStrictEqual({ ok: false, error: 'invalid_draft' });
});

test('draws a map through the bridge, with the same token and JWT, under the map action', async () => {
  const { writer, calls } = setup(() => Response.json({ map: mapToJson(mapOf()) }));
  expect(await writer.draftMap({ campaignId: 'c', request: 'Una cripta.' })).toStrictEqual({
    ok: true,
    value: mapOf(),
  });
  expect(calls[1]?.init?.headers).toMatchObject({ [BRIDGE_TOKEN_HEADER]: 'the-token' });
  expect(JSON.parse(calls[1]?.init?.body as string)).toStrictEqual({
    action: 'draft-map',
    campaignId: 'c',
    request: 'Una cripta.',
  });
});
