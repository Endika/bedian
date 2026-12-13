import { describe, expect, test } from 'vitest';
import { createBridgeGuard, DEV_ORIGINS, sameSecret } from '../../../src/dev/bridge/bridgeGuard';

const TOKEN = 'the-token-of-this-run';

function setup() {
  const seen: Request[] = [];
  const guard = createBridgeGuard({
    token: TOKEN,
    origins: DEV_ORIGINS,
    handle: async (request) => {
      seen.push(request);
      return new Response('{"ok":true}', {
        status: 201,
        headers: { 'Access-Control-Allow-Origin': 'https://elsewhere.example', 'X-Own': 'kept' },
      });
    },
  });
  const call = (init: RequestInit & { headers?: Record<string, string> } = {}) =>
    guard(new Request('http://127.0.0.1:8787/', { method: 'POST', ...init }));
  return { call, seen };
}

const CORS = (origin: string) => ({
  'access-control-allow-origin': origin,
  'access-control-allow-headers':
    'authorization, apikey, content-type, x-client-info, x-bridge-token',
  'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  vary: 'Origin',
});

const headersOf = (response: Response) => Object.fromEntries(response.headers);

describe('the secret comparison', () => {
  test('is true for the same text only, whatever the lengths', () => {
    expect(sameSecret('abc', 'abc')).toBe(true);
    expect(sameSecret('abc', 'abd')).toBe(false);
    expect(sameSecret('abc', 'abcd')).toBe(false);
    expect(sameSecret('', 'abc')).toBe(false);
    expect(sameSecret('', '')).toBe(true);
  });
});

describe('the origins', () => {
  test('are the two addresses of the Vite dev server', () => {
    expect(DEV_ORIGINS).toStrictEqual(['http://localhost:5173', 'http://127.0.0.1:5173']);
  });

  test('that are not those get a 403, with a token or without, even in a preflight', async () => {
    const { call, seen } = setup();
    for (const method of ['POST', 'OPTIONS']) {
      const response = await call({
        method,
        headers: { Origin: 'http://localhost:5174', 'X-Bridge-Token': TOKEN },
      });
      expect(response.status).toBe(403);
      expect(await response.json()).toStrictEqual({ error: 'forbidden_origin' });
      expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
    }
    expect(seen).toStrictEqual([]);
  });
});

describe('the preflight', () => {
  test('is answered for a dev origin without a token, and never reaches the handler', async () => {
    const { call, seen } = setup();
    for (const origin of DEV_ORIGINS) {
      const response = await call({ method: 'OPTIONS', headers: { Origin: origin } });
      expect(response.status).toBe(204);
      expect(headersOf(response)).toStrictEqual(CORS(origin));
    }
    expect(seen).toStrictEqual([]);
  });

  test('has no CORS headers when no page asked', async () => {
    const response = await setup().call({ method: 'OPTIONS' });
    expect(response.status).toBe(204);
    expect(headersOf(response)).toStrictEqual({});
  });
});

describe('the token', () => {
  test.each([
    ['missing', {}],
    ['wrong', { 'X-Bridge-Token': `${TOKEN}x` }],
    ['empty', { 'X-Bridge-Token': '' }],
  ])('refuses a request whose token is %s with a 401', async (_, headers) => {
    const { call, seen } = setup();
    const response = await call({ headers });
    expect(response.status).toBe(401);
    expect(await response.json()).toStrictEqual({ error: 'unauthorized' });
    expect(headersOf(response)).toStrictEqual({ 'content-type': 'application/json' });
    expect(seen).toStrictEqual([]);
  });

  test('lets the page read the refusal', async () => {
    const response = await setup().call({ headers: { Origin: DEV_ORIGINS[0] as string } });
    expect(response.status).toBe(401);
    expect(headersOf(response)).toStrictEqual({
      ...CORS(DEV_ORIGINS[0] as string),
      'content-type': 'application/json',
    });
  });

  test('lets the right one through to the handler, with its answer and its own headers', async () => {
    const { call, seen } = setup();
    const response = await call({
      headers: { Origin: DEV_ORIGINS[1] as string, 'X-Bridge-Token': TOKEN },
      body: '{}',
    });
    expect(seen).toHaveLength(1);
    expect(response.status).toBe(201);
    expect(await response.json()).toStrictEqual({ ok: true });
    expect(headersOf(response)).toStrictEqual({
      ...CORS(DEV_ORIGINS[1] as string),
      'content-type': 'text/plain;charset=UTF-8',
      'x-own': 'kept',
    });
  });

  test('also serves a client that is not a page, which sends no origin', async () => {
    const response = await setup().call({ headers: { 'X-Bridge-Token': TOKEN } });
    expect(response.status).toBe(201);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://elsewhere.example');
  });
});
