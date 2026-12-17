import { describe, expect, test } from 'vitest';
import { createGameLogHttpHandler, MAX_BODY_BYTES } from '../../../src/server/gamelog/gameLogHttp';
import type { MessageError, MessageReply } from '../../../src/server/gamelog/messageHandler';

const JWT = 'aaa.bbb.ccc';
const ORIGIN = 'https://endika.github.io';
const ROW = { seq: 1 } as never;

function setup(
  reply: MessageReply | Error = { ok: true, event: ROW },
  user: string | null = 'ana',
) {
  const seen: { jwt?: string; user?: string; body?: unknown } = {};
  const handle = createGameLogHttpHandler({
    allowedOrigin: ORIGIN,
    async authenticate(jwt) {
      seen.jwt = jwt;
      return user;
    },
    async say(userId, body) {
      seen.user = userId;
      seen.body = body;
      if (reply instanceof Error) throw reply;
      return reply;
    },
  });
  const call = (init: RequestInit = {}) =>
    handle(
      new Request('https://x.supabase.co/functions/v1/table', {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: JSON.stringify({ text: 'hola' }),
        ...init,
      }),
    );
  return { call, seen };
}

describe('a message request', () => {
  test('is answered with the event, for the person of the token and the body as sent', async () => {
    const { call, seen } = setup();
    const response = await call();
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual(ROW);
    expect(seen).toStrictEqual({ jwt: JWT, user: 'ana', body: { text: 'hola' } });
  });

  test('allows only the web origin and answers the preflight', async () => {
    const { call } = setup();
    const response = await call();
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    const preflight = await call({ method: 'OPTIONS', body: null });
    expect(preflight.status).toBe(204);
  });

  test.each([
    ['invalid_request', 400],
    ['not_member', 403],
    ['forbidden', 403],
    ['campaign_full', 409],
    ['rate_limited', 429],
    ['daily_limit', 429],
    ['unavailable', 500],
  ] satisfies [MessageError, number][])(
    'answers %s with %i and nothing else',
    async (error, status) => {
      const response = await setup({ ok: false, error }).call();
      expect(response.status).toBe(status);
      expect(await response.json()).toStrictEqual({ error });
    },
  );

  test('is refused without a session', async () => {
    for (const call of [() => setup(undefined, null).call(), () => setup().call({ headers: {} })]) {
      const response = await call();
      expect(response.status).toBe(401);
      expect(await response.json()).toStrictEqual({ error: 'unauthorized' });
    }
  });

  test('is refused with another method', async () => {
    const response = await setup().call({ method: 'GET', body: null });
    expect(response.status).toBe(405);
  });

  test('is refused when the body is too large, by its header or by its size', async () => {
    const { call } = setup();
    const declared = await call({
      headers: { Authorization: `Bearer ${JWT}`, 'Content-Length': String(MAX_BODY_BYTES + 1) },
    });
    expect(declared.status).toBe(413);
    const sent = await call({ body: 'x'.repeat(MAX_BODY_BYTES + 1) });
    expect(sent.status).toBe(413);
    expect((await call({ body: 'x'.repeat(MAX_BODY_BYTES) })).status).toBe(200);
  });

  test('reads a body that is not JSON as null', async () => {
    const { call, seen } = setup();
    await call({ body: 'nope' });
    expect(seen.body).toBeNull();
  });

  test('answers unavailable when something throws', async () => {
    const response = await setup(new Error('boom')).call();
    expect(response.status).toBe(500);
    expect(await response.json()).toStrictEqual({ error: 'unavailable' });
  });
});
