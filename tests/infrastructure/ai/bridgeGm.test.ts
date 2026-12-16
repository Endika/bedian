import { describe, expect, test } from 'vitest';
import { createBridgeGm } from '../../../src/infrastructure/ai/bridgeGm';
import {
  BRIDGE_TOKEN_HEADER,
  BRIDGE_TOKEN_PATH,
  DEFAULT_BRIDGE_URL,
} from '../../../src/infrastructure/ai/bridgeProtocol';

const GOOD = {
  actor: 'ia',
  steps: 1,
  stop: 'done',
  blocks: [{ kind: 'narration', text: 'Hi' }],
  spoke: [],
  tools: [],
};

const REQUEST = { campaignId: 'c', boardId: 'b' };

type Call = { input: string; init: RequestInit | undefined };

function setup(
  options: { jwt?: string | null; token?: Response; turn?: () => Promise<Response> } = {},
) {
  const calls: Call[] = [];
  const gateway = createBridgeGm({
    url: 'http://127.0.0.1:9999',
    accessToken: async () => (options.jwt === undefined ? 'a.b.c' : options.jwt),
    async fetch(input, init) {
      calls.push({ input, init });
      if (input === BRIDGE_TOKEN_PATH) return options.token ?? new Response('the-token');
      return options.turn ? options.turn() : Response.json(GOOD);
    },
  });
  return { gateway, calls };
}

describe('the bridge protocol', () => {
  test('is the header, the path the dev server serves the token at, and the default address', () => {
    expect(BRIDGE_TOKEN_HEADER).toBe('X-Bridge-Token');
    expect(BRIDGE_TOKEN_PATH).toBe('/__gm-bridge/token');
    expect(DEFAULT_BRIDGE_URL).toBe('http://127.0.0.1:8787');
  });
});

describe('takeTurn', () => {
  test('reads the token, then posts the turn with the token and the JWT', async () => {
    const { gateway, calls } = setup();
    const reply = await gateway.takeTurn({ ...REQUEST, input: 'Entramos.' });
    expect(reply).toStrictEqual({ ok: true, value: { ...GOOD, refused: false } });
    expect(calls.map((call) => call.input)).toStrictEqual([
      '/__gm-bridge/token',
      'http://127.0.0.1:9999',
    ]);
    expect(calls[0]?.init).toBeUndefined();
    expect(calls[1]?.init).toStrictEqual({
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Token': 'the-token',
        Authorization: 'Bearer a.b.c',
      },
      body: JSON.stringify({ ...REQUEST, input: 'Entramos.' }),
    });
  });

  test('sends no Authorization when nobody is signed in, and the bridge refuses it', async () => {
    const { gateway, calls } = setup({
      jwt: null,
      turn: async () => Response.json({ error: 'unauthorized' }, { status: 401 }),
    });
    expect(await gateway.takeTurn(REQUEST)).toStrictEqual({ ok: false, error: 'unknown' });
    expect(calls[1]?.init?.headers).toStrictEqual({
      'Content-Type': 'application/json',
      'X-Bridge-Token': 'the-token',
    });
    expect(calls[1]?.init?.body).toBe(JSON.stringify(REQUEST));
  });

  test('reads the token again for every turn, as the bridge may have restarted', async () => {
    const { gateway, calls } = setup();
    await gateway.takeTurn(REQUEST);
    await gateway.takeTurn(REQUEST);
    expect(calls.map((call) => call.input)).toStrictEqual([
      '/__gm-bridge/token',
      'http://127.0.0.1:9999',
      '/__gm-bridge/token',
      'http://127.0.0.1:9999',
    ]);
  });

  test.each([
    'invalid_request',
    'not_found',
    'out_of_budget',
    'unavailable',
    'invalid_reply',
    'timeout',
  ] as const)('maps the code %s the bridge answers with', async (code) => {
    const { gateway } = setup({
      turn: async () => Response.json({ error: code }, { status: 500 }),
    });
    expect(await gateway.takeTurn(REQUEST)).toStrictEqual({ ok: false, error: code });
  });

  test('does not know a code it was not told about', async () => {
    const { gateway } = setup({
      turn: async () => Response.json({ error: 'forbidden_origin' }, { status: 403 }),
    });
    expect(await gateway.takeTurn(REQUEST)).toStrictEqual({ ok: false, error: 'unknown' });
  });

  test('does not trust an answer that is not a turn', async () => {
    const { gateway } = setup({ turn: async () => Response.json({ actor: 'x' }) });
    expect(await gateway.takeTurn(REQUEST)).toStrictEqual({ ok: false, error: 'unknown' });
  });

  test('says the bridge is down when the dev server has no token to give', async () => {
    const { gateway, calls } = setup({ token: new Response('', { status: 404 }) });
    expect(await gateway.takeTurn(REQUEST)).toStrictEqual({ ok: false, error: 'bridge_down' });
    expect(calls).toHaveLength(1);
  });

  test('says the bridge is down when nothing listens where it should', async () => {
    const { gateway } = setup({
      turn: async () => {
        throw new TypeError('fetch failed');
      },
    });
    expect(await gateway.takeTurn(REQUEST)).toStrictEqual({ ok: false, error: 'bridge_down' });
  });

  test('is unknown when the bridge answers ok with something that is not JSON', async () => {
    const { gateway } = setup({ turn: async () => new Response('not json') });
    expect(await gateway.takeTurn(REQUEST)).toStrictEqual({ ok: false, error: 'unknown' });
  });
});
