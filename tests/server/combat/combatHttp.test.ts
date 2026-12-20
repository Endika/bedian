import { describe, expect, test } from 'vitest';
import { createCombatHttpHandler, MAX_BODY_BYTES } from '../../../src/server/combat/combatHttp';

const JWT = 'aaa.bbb.ccc';
const ORIGIN = 'https://endika.github.io';

type Reply = { ok: true; round?: number } | { ok: false; error: string };

function setup(reply: Reply | Error = { ok: true, round: 2 }, user: string | null = 'ana') {
  const seen: { jwt?: string; route?: string; user?: string; body?: unknown } = {};
  const answer = (route: string) => async (userId: string, body: unknown) => {
    seen.route = route;
    seen.user = userId;
    seen.body = body;
    if (reply instanceof Error) throw reply;
    return reply as never;
  };
  const handle = createCombatHttpHandler({
    allowedOrigin: ORIGIN,
    async authenticate(jwt) {
      seen.jwt = jwt;
      return user;
    },
    start: answer('start'),
    act: answer('act'),
    endTurn: answer('endTurn'),
    end: answer('end'),
    hold: answer('hold'),
    view: answer('view'),
  });
  const call = (route = 'start', init: RequestInit = {}) =>
    handle(
      new Request(`https://x.supabase.co/functions/v1/combat/${route}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: JSON.stringify({ campaignId: 'c' }),
        ...init,
      }),
    );
  return { call, seen };
}

describe('a combat request', () => {
  test.each([
    ['start', 'start'],
    ['act', 'act'],
    ['end-turn', 'endTurn'],
    ['end', 'end'],
    ['hold', 'hold'],
    ['view', 'view'],
  ])('to %s goes to its handler with the person and the body as sent', async (route, handler) => {
    const { call, seen } = setup();
    const response = await call(route);
    expect(response.status).toBe(200);
    expect(seen).toStrictEqual({
      jwt: JWT,
      route: handler,
      user: 'ana',
      body: { campaignId: 'c' },
    });
  });

  test('goes to its handler with a slash at the end too', async () => {
    const { call, seen } = setup();
    expect((await call('end-turn/')).status).toBe(200);
    expect(seen.route).toBe('endTurn');
  });

  test('is answered with the reply and without its ok', async () => {
    const response = await setup().call();
    expect(await response.json()).toStrictEqual({ round: 2 });
  });

  test('allows only the web origin and answers the preflight', async () => {
    const { call } = setup();
    expect((await call()).headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect((await call('start', { method: 'OPTIONS', body: null })).status).toBe(204);
  });

  test.each([
    ['invalid_request', 400],
    ['forbidden', 403],
    ['not_your_turn', 403],
    ['cannot_act', 409],
    ['nothing_left', 409],
    ['not_prone', 409],
    ['turn_moved', 409],
    ['unknown_attack', 422],
    ['target_not_found', 404],
    ['invalid_target', 422],
    ['out_of_range', 422],
    ['no_line_of_sight', 422],
    ['campaign_not_found', 404],
    ['board_not_found', 404],
    ['token_not_found', 404],
    ['player_not_found', 404],
    ['no_combat', 404],
    ['combat_running', 409],
    ['not_active_board', 409],
    ['conflict', 409],
    ['token_down', 422],
    ['no_foes', 422],
    ['too_many_groups', 422],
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
      () => setup().call('start', { headers: {} }),
    ]) {
      const response = await call();
      expect(response.status).toBe(401);
      expect(await response.json()).toStrictEqual({ error: 'unauthorized' });
    }
  });

  test('is refused with another method or another route', async () => {
    expect((await setup().call('start', { method: 'GET', body: null })).status).toBe(405);
    expect((await setup().call('nothing')).status).toBe(404);
  });

  test('is refused when the body is too large, by its header or by its size', async () => {
    const { call } = setup();
    const declared = await call('start', {
      headers: { Authorization: `Bearer ${JWT}`, 'Content-Length': String(MAX_BODY_BYTES + 1) },
    });
    expect(declared.status).toBe(413);
    expect((await call('start', { body: 'x'.repeat(MAX_BODY_BYTES + 1) })).status).toBe(413);
    expect((await call('start', { body: 'x'.repeat(MAX_BODY_BYTES) })).status).toBe(200);
  });

  test('reads a body that is not JSON as null', async () => {
    const { call, seen } = setup();
    await call('start', { body: 'nope' });
    expect(seen.body).toBeNull();
  });

  test('answers unavailable when something throws', async () => {
    const response = await setup(new Error('boom')).call();
    expect(response.status).toBe(500);
    expect(await response.json()).toStrictEqual({ error: 'unavailable' });
  });
});
