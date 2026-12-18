import { describe, expect, test } from 'vitest';
import {
  type AssetsHttpDeps,
  createAssetsHttpHandler,
} from '../../../src/server/assets/assetsHttp';

const JWT = 'aaa.bbb.ccc';
const ORIGIN = 'https://endika.github.io';

type Calls = { route: string; user?: string; body?: unknown }[];

function setup(overrides: Partial<AssetsHttpDeps> = {}, user: string | null = 'ana') {
  const calls: Calls = [];
  const deps: AssetsHttpDeps = {
    allowedOrigin: ORIGIN,
    authenticate: async () => user,
    uploadUrl: async (userId, body) => {
      calls.push({ route: 'upload-url', user: userId, body });
      return {
        ok: true,
        assetId: 'f1',
        url: 'https://r2/x',
        headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=3600' },
      };
    },
    confirmUpload: async (userId, body) => {
      calls.push({ route: 'confirm-upload', user: userId, body });
      return { ok: true, asset: { id: 'f1', kind: 'image', bytes: 5, width: 1, height: 2 } };
    },
    signUrls: async (userId, body) => {
      calls.push({ route: 'sign', user: userId, body });
      return { ok: true, urls: { f1: 'https://r2/y' }, expiresAt: '2026-12-21T12:00:00.000Z' };
    },
    tidy: async (userId, body) => {
      calls.push({ route: 'tidy', user: userId, body });
      return { ok: true };
    },
    deleteAccount: async (userId) => {
      calls.push({ route: 'delete-account', user: userId });
      return { ok: true };
    },
    ...overrides,
  };
  const handle = createAssetsHttpHandler(deps);
  const call = (route: string, init: RequestInit = {}) =>
    handle(
      new Request(`https://x.supabase.co/functions/v1/assets/${route}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: JSON.stringify({ a: 1 }),
        ...init,
      }),
    );
  return { call, calls, handle };
}

describe('the routes', () => {
  test('upload-url answers the ticket, for the person of the token and the body as sent', async () => {
    const { call, calls } = setup();
    const response = await call('upload-url');
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({
      assetId: 'f1',
      url: 'https://r2/x',
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=3600' },
    });
    expect(calls).toStrictEqual([{ route: 'upload-url', user: 'ana', body: { a: 1 } }]);
  });

  test('confirm-upload answers the asset', async () => {
    const response = await setup().call('confirm-upload');
    expect(await response.json()).toStrictEqual({
      asset: { id: 'f1', kind: 'image', bytes: 5, width: 1, height: 2 },
    });
  });

  test('sign answers the urls and when they end', async () => {
    const { call, calls } = setup();
    const response = await call('sign');
    expect(await response.json()).toStrictEqual({
      urls: { f1: 'https://r2/y' },
      expiresAt: '2026-12-21T12:00:00.000Z',
    });
    expect(calls[0]).toStrictEqual({ route: 'sign', user: 'ana', body: { a: 1 } });
  });

  test('tidy answers an empty object for the person of the token and the body as sent', async () => {
    const { call, calls } = setup();
    const response = await call('tidy');
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({});
    expect(calls).toStrictEqual([{ route: 'tidy', user: 'ana', body: { a: 1 } }]);
  });

  test('delete-account acts on the person of the token and reads no body', async () => {
    const { call, calls } = setup();
    const response = await call('delete-account', { body: 'x'.repeat(100_000) });
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ ok: true });
    expect(calls).toStrictEqual([{ route: 'delete-account', user: 'ana' }]);
  });

  test('a failing deletion answers unavailable with no detail', async () => {
    const { call } = setup({
      deleteAccount: async () => {
        throw new Error('secret detail');
      },
    });
    const response = await call('delete-account');
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('{"error":"unavailable"}');
  });

  test('an unknown route is not found, even with a name that exists in every object', async () => {
    for (const route of ['nope', 'check', 'constructor', 'toString', '', 'upload-url/x']) {
      const { call, calls } = setup();
      const response = await call(route);
      expect(response.status).toBe(404);
      expect(await response.json()).toStrictEqual({ error: 'not_found' });
      expect(calls).toStrictEqual([]);
    }
  });

  test('the route is the last part of the path, wherever the function is mounted', async () => {
    const { handle, calls } = setup();
    const response = await handle(
      new Request('https://x.supabase.co/assets/sign', {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: '{}',
      }),
    );
    expect(response.status).toBe(200);
    expect(calls[0]?.route).toBe('sign');
  });
});

describe('the refusals', () => {
  test.each([
    ['upload-url', 'invalid_request', 400],
    ['upload-url', 'unsupported_type', 415],
    ['upload-url', 'too_large', 413],
    ['upload-url', 'quota_exceeded', 409],
    ['upload-url', 'unavailable', 500],
    ['confirm-upload', 'invalid_request', 400],
    ['confirm-upload', 'not_found', 404],
    ['confirm-upload', 'not_uploaded', 409],
    ['confirm-upload', 'rejected', 422],
    ['sign', 'invalid_request', 400],
    ['tidy', 'invalid_request', 400],
  ])('%s refusing with %s is a %i with only its code', async (route, error, status) => {
    const { call } = setup({
      uploadUrl: async () => ({ ok: false, error }) as never,
      confirmUpload: async () => ({ ok: false, error }) as never,
      signUrls: async () => ({ ok: false, error }) as never,
      tidy: async () => ({ ok: false, error }) as never,
    });
    const response = await call(route);
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test.each(['upload-url', 'confirm-upload', 'sign', 'tidy', 'delete-account'])(
    'without a valid bearer token %s is unauthorized and nothing runs',
    async (route) => {
      for (const headers of [{}, { Authorization: 'Bearer nope' }, { Authorization: JWT }]) {
        const { call, calls } = setup();
        const response = await call(route, { headers });
        expect(response.status).toBe(401);
        expect(await response.json()).toStrictEqual({ error: 'unauthorized' });
        expect(calls).toStrictEqual([]);
      }
    },
  );

  test('a token that is not a session is unauthorized', async () => {
    const { call, calls } = setup({}, null);
    expect((await call('delete-account')).status).toBe(401);
    expect(calls).toStrictEqual([]);
  });

  test('only POST and OPTIONS are served', async () => {
    const { call } = setup();
    for (const method of ['GET', 'PUT', 'DELETE']) {
      const response = await call('delete-account', { method, body: null });
      expect(response.status).toBe(405);
      expect(await response.json()).toStrictEqual({ error: 'method_not_allowed' });
    }
  });

  test('the preflight answers 204 with the headers of the origin and no body', async () => {
    const response = await setup().call('sign', { method: 'OPTIONS', body: null, headers: {} });
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(response.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS');
    expect(response.headers.get('Access-Control-Allow-Headers')).toBe(
      'authorization, apikey, content-type, x-client-info',
    );
    expect(response.headers.get('Vary')).toBe('Origin');
    expect(await response.text()).toBe('');
  });

  test('every answer names the origin, is JSON and is never cached', async () => {
    const response = await setup().call('sign');
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(response.headers.get('Content-Type')).toBe('application/json');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const refused = await setup().call('nope');
    expect(refused.headers.get('Cache-Control')).toBe('no-store');
  });

  test('a body over 4 KiB is refused before the handler sees it', async () => {
    const { call, calls } = setup();
    const response = await call('upload-url', { body: 'x'.repeat(5000) });
    expect(response.status).toBe(413);
    expect(await response.json()).toStrictEqual({ error: 'payload_too_large' });
    expect(calls).toStrictEqual([]);
  });

  test('a body that is not JSON reaches the handler as null', async () => {
    const { call, calls } = setup();
    await call('sign', { body: '{nope' });
    expect(calls[0]?.body).toBeNull();
  });

  test('a handler that fails answers a generic error with nothing inside', async () => {
    const { call } = setup({
      signUrls: async () => {
        throw new Error('relation "assets" has a secret in it');
      },
    });
    const response = await call('sign');
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('{"error":"unavailable"}');
  });

  test('an authentication that fails answers the same', async () => {
    const { call } = setup({
      authenticate: async () => {
        throw new Error('network down');
      },
    });
    const response = await call('delete-account');
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('{"error":"unavailable"}');
  });
});
