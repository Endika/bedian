import { describe, expect, test } from 'vitest';
import { answerWith, createEndpoint, type RequestHandler } from '../../src/server/endpoint';

const JWT = 'aaa.bbb.ccc';
const LIMIT = 100;

function setup(
  handler: RequestHandler = async () => ({ ok: true }),
  { user = 'ana' as string | null, single = false, headers = {} } = {},
) {
  const seen: unknown[] = [];
  const faults: string[] = [];
  const recorded =
    (route: string): RequestHandler =>
    (userId, body) => {
      seen.push([route, userId, body]);
      return handler(userId, body);
    };
  const handle = createEndpoint<'open' | 'shut-all'>({
    allowedOrigin: 'https://app.example',
    async authenticate(jwt) {
      if (jwt !== JWT) throw new Error('another token');
      return user;
    },
    maxBodyBytes: LIMIT,
    headers,
    onFault: (code) => faults.push(code),
    handlers: single
      ? recorded('single')
      : { open: recorded('open'), 'shut-all': recorded('shut-all') },
  });
  const call = (path = 'open', init: RequestInit = {}) =>
    handle(
      new Request(`https://x.supabase.co/functions/v1/door/${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: '{"a":1}',
        ...init,
      }),
    );
  return { call, seen, faults };
}

const refusal = async (asked: Promise<Response>) => {
  const response = await asked;
  return [response.status, await response.json()];
};

describe('an endpoint', () => {
  test('gives the handler of the route the person and the body, and answers its reply without the ok', async () => {
    const reply = async () => ({ ok: true as const, day: 5 });
    const { call, seen } = setup(reply, { headers: { 'Cache-Control': 'no-store' } });
    const response = await call('shut-all/');
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ day: 5 });
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://app.example');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(seen).toStrictEqual([['shut-all', 'ana', { a: 1 }]]);
  });

  test('knows only its routes, by the last part of the path', async () => {
    const { call, seen } = setup();
    for (const path of ['', 'opens', 'open/now', 'constructor']) {
      expect(await refusal(call(path))).toStrictEqual([404, { error: 'not_found' }]);
    }
    expect(seen).toStrictEqual([]);
  });

  test('with a single handler takes any path', async () => {
    const { call, seen } = setup(undefined, { single: true });
    await call('whatever');
    expect(seen).toStrictEqual([['single', 'ana', { a: 1 }]]);
  });

  test('reads a body that is not JSON as null', async () => {
    const { call, seen } = setup();
    await call('open', { body: 'nope' });
    expect(seen).toStrictEqual([['open', 'ana', null]]);
  });

  test('takes only POST, and answers the preflight', async () => {
    const { call } = setup();
    expect((await call('open', { method: 'OPTIONS', body: null })).status).toBe(204);
    expect(await refusal(call('open', { method: 'GET', body: null }))).toStrictEqual([
      405,
      { error: 'method_not_allowed' },
    ]);
  });

  test('refuses who has no session', async () => {
    const unauthorized = [401, { error: 'unauthorized' }];
    expect(await refusal(setup().call('open', { headers: {} }))).toStrictEqual(unauthorized);
    expect(await refusal(setup(undefined, { user: null }).call())).toStrictEqual(unauthorized);
  });

  test('refuses a body over the limit, and reads one of exactly the limit', async () => {
    const { call, seen } = setup();
    expect(await refusal(call('open', { body: 'x'.repeat(LIMIT + 1) }))).toStrictEqual([
      413,
      { error: 'payload_too_large' },
    ]);
    expect(seen).toStrictEqual([]);
    expect((await call('open', { body: 'x'.repeat(LIMIT) })).status).toBe(200);
  });

  test('answers a refusal with its status, its code and the details it may tell', async () => {
    const refused = (reply: object) =>
      refusal(setup(async () => ({ ok: false, ...reply }) as never).call());
    expect(await refused({ error: 'stale_version' })).toStrictEqual([
      409,
      { error: 'stale_version' },
    ]);
    expect(
      await refused({ error: 'move_refused', reason: 'wall', step: 0, table: 'boards' }),
    ).toStrictEqual([422, { error: 'move_refused', reason: 'wall', step: 0 }]);
    expect(await refused({ error: 'out_of_budget', scope: 'daily' })).toStrictEqual([
      429,
      { error: 'out_of_budget', scope: 'daily' },
    ]);
  });

  test('tells nothing of what fails, in the handler or in the session', async () => {
    const unavailable = [500, { error: 'unavailable' }];
    const broken = setup(async () => {
      throw new Error('boards is down');
    });
    expect(await refusal(broken.call())).toStrictEqual(unavailable);
    const headers = { Authorization: 'Bearer x.y.z' };
    expect(await refusal(setup().call('open', { headers }))).toStrictEqual(unavailable);
    expect(broken.faults).toStrictEqual(['open_threw: Error']);
  });

  test('tells the faults of the server by route and code, and not what a person did wrong', async () => {
    const down = setup(async () => ({ ok: false, error: 'unavailable' }));
    await down.call('shut-all');
    expect(down.faults).toStrictEqual(['shut-all_unavailable']);
    const odd = setup(
      async () => {
        throw 'no reason';
      },
      { single: true },
    );
    await odd.call('anything');
    expect(odd.faults).toStrictEqual(['request_threw: string']);
    const refused = setup(async () => ({ ok: false, error: 'rate_limited' }));
    await refused.call();
    expect(refused.faults).toStrictEqual([]);
    const model = setup(async () => ({ ok: false, error: 'timeout' }));
    await model.call();
    expect(model.faults).toStrictEqual([]);
  });
});

test('answerWith answers what the reply keeps in the key, and leaves a refusal as it is', async () => {
  const good = answerWith('roll', async (user, body) => ({
    ok: true as const,
    roll: { user, body },
  }));
  expect(await good('ana', 1)).toStrictEqual({ ok: true, user: 'ana', body: 1 });
  const refused = { ok: false, error: 'conflict' } as const;
  expect(await answerWith('roll', async () => refused)('ana', 1)).toBe(refused);
});
