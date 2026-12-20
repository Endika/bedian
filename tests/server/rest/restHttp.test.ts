import { describe, expect, test } from 'vitest';
import { MAX_RESTERS } from '../../../src/server/rest/restBody';
import { createRestHttpHandler, MAX_BODY_BYTES } from '../../../src/server/rest/restHttp';

const JWT = 'aaa.bbb.ccc';
const ORIGIN = 'https://endika.github.io';

type Reply = { ok: true; day?: number } | { ok: false; error: string };

function setup(reply: Reply | Error = { ok: true, day: 5 }, user: string | null = 'ana') {
  const seen: { jwt?: string; route?: string; user?: string; body?: unknown } = {};
  const answer = (route: string) => async (userId: string, body: unknown) => {
    seen.route = route;
    seen.user = userId;
    seen.body = body;
    if (reply instanceof Error) throw reply;
    return reply as never;
  };
  const handle = createRestHttpHandler({
    allowedOrigin: ORIGIN,
    async authenticate(jwt) {
      seen.jwt = jwt;
      return user;
    },
    view: answer('view'),
    preview: answer('preview'),
    apply: answer('apply'),
    spend: answer('spend'),
    needs: answer('needs'),
    sleep: answer('sleep'),
  });
  const call = (route = 'apply', init: RequestInit = {}) =>
    handle(
      new Request(`https://x.supabase.co/functions/v1/rest/${route}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: JSON.stringify({ campaignId: 'c' }),
        ...init,
      }),
    );
  return { call, seen };
}

describe('a rest request', () => {
  test.each(['view', 'preview', 'apply', 'spend', 'needs', 'sleep'])(
    'to %s goes to its handler with the person and the body as sent',
    async (route) => {
      const { call, seen } = setup();
      const response = await call(route);
      expect(response.status).toBe(200);
      expect(seen).toStrictEqual({ jwt: JWT, route, user: 'ana', body: { campaignId: 'c' } });
    },
  );

  test('goes to its handler with a slash at the end too', async () => {
    const { call, seen } = setup();
    expect((await call('preview/')).status).toBe(200);
    expect(seen.route).toBe('preview');
  });

  test('is answered with the reply and without its ok', async () => {
    expect(await (await setup().call()).json()).toStrictEqual({ day: 5 });
  });

  test('allows only the web origin and answers the preflight', async () => {
    const { call } = setup();
    expect((await call()).headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect((await call('apply', { method: 'OPTIONS', body: null })).status).toBe(204);
  });

  test.each([
    ['invalid_request', 400],
    ['forbidden', 403],
    ['campaign_not_found', 404],
    ['combat_running', 409],
    ['day_moved', 409],
    ['conflict', 409],
    ['someone_is_dying', 409],
    ['would_die', 409],
    ['no_short_rest', 409],
    ['cannot_spend', 409],
    ['invalid_target', 422],
    ['nobody_to_rest', 422],
    ['rate_limited', 429],
    ['unavailable', 500],
  ])('answers %s with %i and nothing else', async (error, status) => {
    const response = await setup({ ok: false, error }).call();
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test('is refused without a session', async () => {
    for (const call of [
      () => setup(undefined, null).call(),
      () => setup().call('apply', { headers: {} }),
    ]) {
      const response = await call();
      expect(response.status).toBe(401);
      expect(await response.json()).toStrictEqual({ error: 'unauthorized' });
    }
  });

  test('is refused with another method or another route', async () => {
    expect((await setup().call('apply', { method: 'GET', body: null })).status).toBe(405);
    expect((await setup().call('nothing')).status).toBe(404);
  });

  test('is refused when the body is too large, by its header or by its size', async () => {
    const { call } = setup();
    const declared = await call('apply', {
      headers: { Authorization: `Bearer ${JWT}`, 'Content-Length': '8193' },
    });
    expect(declared.status).toBe(413);
    expect((await call('apply', { body: 'x'.repeat(8193) })).status).toBe(413);
    expect((await call('apply', { body: 'x'.repeat(8192) })).status).toBe(200);
  });

  test('has room for a request that names as many characters as a table may', () => {
    const body = JSON.stringify({
      campaignId: 'c0000000-0000-4000-8000-000000000001',
      requestKey: 'e0000000-0000-4000-8000-000000000001',
      day: 100000,
      kind: 'short',
      interrupted: false,
      characterIds: Array.from(
        { length: MAX_RESTERS },
        () => 'ca000000-0000-4000-8000-000000000001',
      ),
    });
    expect(body.length).toBeLessThan(MAX_BODY_BYTES);
  });

  test('reads a body that is not JSON as null', async () => {
    const { call, seen } = setup();
    await call('apply', { body: 'nope' });
    expect(seen.body).toBeNull();
  });

  test('answers unavailable when something throws', async () => {
    const response = await setup(new Error('boom')).call();
    expect(response.status).toBe(500);
    expect(await response.json()).toStrictEqual({ error: 'unavailable' });
  });
});
