import { describe, expect, test } from 'vitest';
import type { RollError, RollReply } from '../../../src/server/dice/rollHandler';
import { createRollHttpHandler, MAX_BODY_BYTES } from '../../../src/server/dice/rollHttp';

const JWT = 'aaa.bbb.ccc';
const ORIGIN = 'https://endika.github.io';
const ROW = { id: 'r1', total: 4 } as never;
const REVEALED = { id: 'r2', total: 9 } as never;

function setup(
  reply: RollReply | Error = { ok: true, roll: ROW },
  user: string | null = 'ana',
  reveal: RollReply = { ok: true, roll: REVEALED },
) {
  const seen: { jwt?: string; user?: string; body?: unknown; revealed?: unknown } = {};
  const handle = createRollHttpHandler({
    allowedOrigin: ORIGIN,
    async authenticate(jwt) {
      seen.jwt = jwt;
      return user;
    },
    async roll(userId, body) {
      seen.user = userId;
      seen.body = body;
      if (reply instanceof Error) throw reply;
      return reply;
    },
    async reveal(userId, body) {
      seen.revealed = { user: userId, body };
      return reveal;
    },
  });
  const call = (init: RequestInit = {}) =>
    handle(
      new Request('https://x.supabase.co/functions/v1/roll', {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: JSON.stringify({ spec: '1d6' }),
        ...init,
      }),
    );
  return { call, seen };
}

describe('a roll request', () => {
  test('is answered with the roll, for the person of the token and the body as sent', async () => {
    const { call, seen } = setup();
    const response = await call();
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual(ROW);
    expect(seen).toStrictEqual({ jwt: JWT, user: 'ana', body: { spec: '1d6' } });
    expect(response.headers.get('Content-Type')).toBe('application/json');
  });

  test('accepts a token with dashes and underscores, as base64url has', async () => {
    const { call, seen } = setup();
    const response = await call({ headers: { Authorization: 'Bearer ey-J.a-b.c_d' } });
    expect(response.status).toBe(200);
    expect(seen.jwt).toBe('ey-J.a-b.c_d');
  });

  test('allows only the web origin and says the answer depends on it', async () => {
    const response = await setup().call();
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(response.headers.get('Vary')).toBe('Origin');
  });

  test.each([
    ['invalid_request', 400],
    ['invalid_spec', 400],
    ['wrong_dice_count', 400],
    ['face_out_of_range', 400],
    ['physical_disabled', 403],
    ['not_member', 403],
    ['forbidden', 403],
    ['conflict', 409],
    ['campaign_full', 409],
    ['rate_limited', 429],
    ['unavailable', 500],
  ] satisfies [RollError, number][])(
    'a refusal %s is a %i with only its code',
    async (error, status) => {
      const response = await setup({ ok: false, error }).call();
      expect(response.status).toBe(status);
      expect(await response.json()).toStrictEqual({ error });
    },
  );

  test('without a token, or with a token that is not a bearer of three parts, is unauthorized', async () => {
    for (const headers of [
      {},
      { Authorization: 'Bearer nope' },
      { Authorization: JWT },
      { Authorization: `Bearer ${JWT} extra` },
      { Authorization: `x Bearer ${JWT}` },
      { Authorization: 'Bearer a.b' },
    ]) {
      const { call, seen } = setup();
      const response = await call({ headers });
      expect(response.status).toBe(401);
      expect(await response.json()).toStrictEqual({ error: 'unauthorized' });
      expect(seen.user).toBeUndefined();
    }
  });

  test('with a token that is not a session is unauthorized', async () => {
    const { call, seen } = setup(undefined, null);
    expect((await call()).status).toBe(401);
    expect(seen.user).toBeUndefined();
  });

  test('with a body that is not JSON reaches the handler as null, which refuses it', async () => {
    const { call, seen } = setup({ ok: false, error: 'invalid_request' });
    const response = await call({ body: '{nope' });
    expect(seen.body).toBeNull();
    expect(response.status).toBe(400);
  });

  test('that makes the handler fail answers a generic error with nothing inside', async () => {
    const response = await setup(new Error('relation "rolls" has a secret in it')).call();
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('{"error":"unavailable"}');
  });

  test('that makes the authentication fail answers the same generic error', async () => {
    const handle = createRollHttpHandler({
      allowedOrigin: ORIGIN,
      authenticate: async () => {
        throw new Error('network down');
      },
      roll: async () => ({ ok: true, roll: ROW }),
      reveal: async () => ({ ok: true, roll: ROW }),
    });
    const response = await handle(
      new Request('https://x', { method: 'POST', headers: { Authorization: `Bearer ${JWT}` } }),
    );
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('{"error":"unavailable"}');
  });
});

describe('a reveal request', () => {
  const reveal = (body: unknown) => ({ body: JSON.stringify(body) });

  test('goes to the reveal handler, with the person and the body, and not to the roll', async () => {
    const { call, seen } = setup();
    const response = await call(reveal({ action: 'reveal', rollId: 'r2' }));
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual(REVEALED);
    expect(seen.revealed).toStrictEqual({
      user: 'ana',
      body: { action: 'reveal', rollId: 'r2' },
    });
    expect(seen.user).toBeUndefined();
  });

  test('is refused with its code, and without a session it is unauthorized', async () => {
    const refused = setup(undefined, 'ana', { ok: false, error: 'forbidden' });
    const response = await refused.call(reveal({ action: 'reveal', rollId: 'r2' }));
    expect([response.status, await response.json()]).toStrictEqual([403, { error: 'forbidden' }]);
    const anonymous = setup(undefined, null);
    expect((await anonymous.call(reveal({ action: 'reveal' }))).status).toBe(401);
    expect(anonymous.seen.revealed).toBeUndefined();
  });

  test('is only what says exactly reveal: anything else is a roll', async () => {
    for (const action of ['Reveal', 'roll', 1, null]) {
      const { call, seen } = setup();
      await call(reveal({ action, spec: '1d6' }));
      expect(seen.revealed).toBeUndefined();
      expect(seen.user).toBe('ana');
    }
    const { call, seen } = setup();
    await call(reveal(['reveal']));
    expect(seen.revealed).toBeUndefined();
  });
});

describe('the size of the body', () => {
  const big = (bytes: number) => JSON.stringify({ purpose: 'x'.repeat(bytes) });

  test('is at most 4 KiB', async () => {
    expect(MAX_BODY_BYTES).toBe(4096);
    const exact = `{"p":"${'x'.repeat(MAX_BODY_BYTES - 8)}"}`;
    expect(new TextEncoder().encode(exact).length).toBe(MAX_BODY_BYTES);
    const { call, seen } = setup();
    expect((await call({ body: exact })).status).toBe(200);
    expect(seen.body).toStrictEqual({ p: 'x'.repeat(MAX_BODY_BYTES - 8) });
  });

  test('declared as exactly the limit is read', async () => {
    const { call, seen } = setup();
    const response = await call({
      headers: { Authorization: `Bearer ${JWT}`, 'Content-Length': String(MAX_BODY_BYTES) },
    });
    expect(response.status).toBe(200);
    expect(seen.body).toStrictEqual({ spec: '1d6' });
  });

  test('keeps a character that arrives split between two chunks', async () => {
    const { call, seen } = setup();
    const bytes = new TextEncoder().encode('{"p":"ñ"}');
    const cut = bytes.indexOf(0xc3) + 1;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, cut));
        controller.enqueue(bytes.slice(cut));
        controller.close();
      },
    });
    expect((await call({ body: stream, duplex: 'half' } as RequestInit)).status).toBe(200);
    expect(seen.body).toStrictEqual({ p: 'ñ' });
  });

  test('over that, as declared, is refused without reading it', async () => {
    const { call, seen } = setup();
    const response = await call({
      body: 'x',
      headers: { Authorization: `Bearer ${JWT}`, 'Content-Length': String(MAX_BODY_BYTES + 1) },
    });
    expect(response.status).toBe(413);
    expect(await response.json()).toStrictEqual({ error: 'payload_too_large' });
    expect(seen.user).toBeUndefined();
  });

  test('over that, as read, is refused even if nothing was declared', async () => {
    const { call, seen } = setup();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const chunk = new TextEncoder().encode('x'.repeat(1000));
        for (let n = 0; n < 5; n++) controller.enqueue(chunk);
        controller.close();
      },
    });
    const response = await call({ body: stream, duplex: 'half' } as RequestInit);
    expect(response.status).toBe(413);
    expect(seen.user).toBeUndefined();
  });

  test('counts bytes, not characters', async () => {
    const { call } = setup();
    expect((await call({ body: big(MAX_BODY_BYTES / 2).replace(/x/g, 'ñ') })).status).toBe(413);
  });

  test('an empty body reaches the handler as null', async () => {
    const { call, seen } = setup({ ok: false, error: 'invalid_request' });
    const response = await call({ body: null });
    expect(response.status).toBe(400);
    expect(seen.body).toBeNull();
  });
});

describe('other methods', () => {
  test('the preflight is answered with what the browser may send', async () => {
    const response = await setup().call({ method: 'OPTIONS', body: null, headers: {} });
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(response.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS');
    expect(response.headers.get('Access-Control-Allow-Headers')).toBe(
      'authorization, apikey, content-type, x-client-info',
    );
  });

  test.each(['GET', 'PUT', 'DELETE'])('%s is not allowed', async (method) => {
    const { call, seen } = setup();
    const response = await call({ method, body: null });
    expect(response.status).toBe(405);
    expect(await response.json()).toStrictEqual({ error: 'method_not_allowed' });
    expect(seen.jwt).toBeUndefined();
  });
});
