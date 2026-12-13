import { describe, expect, test } from 'vitest';
import { createBridgeCallsClient } from '../../../src/infrastructure/ai/bridgeCalls';
import {
  BRIDGE_CALLS_PATH,
  BRIDGE_TOKEN_PATH,
} from '../../../src/infrastructure/ai/bridgeProtocol';

type Call = { input: string; init: RequestInit | undefined };

function setup(options: { token?: Response; answer?: Response } = {}) {
  const calls: Call[] = [];
  const client = createBridgeCallsClient({
    url: 'http://127.0.0.1:9999',
    async fetch(input, init) {
      calls.push({ input, init });
      if (input === BRIDGE_TOKEN_PATH) return options.token ?? new Response('the-token');
      return options.answer ?? Response.json([{ id: 2 }, { id: 1 }]);
    },
  });
  return { client, calls };
}

describe('the bridge calls client', () => {
  test('is asked at /calls', () => {
    expect(BRIDGE_CALLS_PATH).toBe('/calls');
  });

  test('lists the calls with the token of the dev server', async () => {
    const { client, calls } = setup();
    expect(await client.list()).toStrictEqual([{ id: 2 }, { id: 1 }]);
    expect(calls).toStrictEqual([
      { input: BRIDGE_TOKEN_PATH, init: undefined },
      {
        input: 'http://127.0.0.1:9999/calls',
        init: { method: 'GET', headers: { 'X-Bridge-Token': 'the-token' } },
      },
    ]);
  });

  test('clears them with DELETE', async () => {
    const { client, calls } = setup({ answer: new Response(null, { status: 204 }) });
    expect(await client.clear()).toBeUndefined();
    expect(calls[1]).toStrictEqual({
      input: 'http://127.0.0.1:9999/calls',
      init: { method: 'DELETE', headers: { 'X-Bridge-Token': 'the-token' } },
    });
  });

  test('fails when the token is not served, asking the bridge for nothing', async () => {
    const { client, calls } = setup({ token: new Response('no', { status: 404 }) });
    await expect(client.list()).rejects.toThrow(new TypeError('the bridge token is not served'));
    expect(calls).toHaveLength(1);
  });

  test('fails when the bridge refuses', async () => {
    const { client } = setup({ answer: new Response('{}', { status: 401 }) });
    await expect(client.clear()).rejects.toThrow(new TypeError('the bridge answered 401'));
  });
});
