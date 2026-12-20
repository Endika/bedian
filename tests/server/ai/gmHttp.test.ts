import { describe, expect, test } from 'vitest';
import type { DossierReply } from '../../../src/server/ai/dossierHandler';
import { createGmHttpHandler, MAX_BODY_BYTES } from '../../../src/server/ai/gmHttp';
import type { GmTurnReply } from '../../../src/server/ai/gmTurnHandler';
import type { OpenStoryReply } from '../../../src/server/turn/openStoryHandler';

const JWT = 'aaa.bbb.ccc';
const ORIGIN = 'https://endika.github.io';

const GOOD: GmTurnReply = {
  ok: true,
  actor: 'ia',
  steps: 1,
  stop: 'done',
  blocks: [{ kind: 'narration', text: 'Hi' }],
  spoke: [],
  tools: [],
};

type Options = { turn?: GmTurnReply | DossierReply | OpenStoryReply | Error; user?: string | null };

function setup({ turn = GOOD, user = 'ana' }: Options = {}) {
  const seen: { jwt?: string; user?: string; body?: unknown } = {};
  const handle = createGmHttpHandler({
    allowedOrigin: ORIGIN,
    async authenticate(jwt) {
      seen.jwt = jwt;
      return user;
    },
    async turn(userId, body) {
      Object.assign(seen, { user: userId, body });
      if (turn instanceof Error) throw turn;
      return turn;
    },
  });
  const call = (init: RequestInit = {}) =>
    handle(
      new Request('https://x.supabase.co/functions/v1/gm', {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: JSON.stringify({ hello: 1 }),
        ...init,
      }),
    );
  return { call, seen, handle };
}

describe('a game master turn request', () => {
  test('is answered with the reply without its ok flag, for the person of the token', async () => {
    const { call, seen } = setup();
    const response = await call();
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({
      actor: 'ia',
      steps: 1,
      stop: 'done',
      blocks: [{ kind: 'narration', text: 'Hi' }],
      spoke: [],
      tools: [],
    });
    expect(seen).toStrictEqual({ jwt: JWT, user: 'ana', body: { hello: 1 } });
    expect(response.headers.get('Content-Type')).toBe('application/json');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  test('allows only the web origin and says the answer depends on it', async () => {
    const response = await setup().call();
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(response.headers.get('Vary')).toBe('Origin');
  });

  test.each([
    ['invalid_request', 400],
    ['not_found', 404],
    ['human_gm', 409],
    ['already_begun', 409],
    ['out_of_budget', 429],
    ['unavailable', 500],
    ['invalid_reply', 502],
    ['invalid_draft', 502],
    ['timeout', 504],
  ] as const)('a refused turn %s is a %i with only its code', async (error, status) => {
    const response = await setup({ turn: { ok: false, error } }).call();
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test('a dossier is answered without its ok flag, like a turn', async () => {
    const response = await setup({ turn: { ok: true, dossier: { title: 'La mina' } } }).call();
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ dossier: { title: 'La mina' } });
  });

  test('an opened story is answered with how much was narrated', async () => {
    const response = await setup({ turn: { ok: true, narrated: 2 } }).call();
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ narrated: 2 });
  });

  test('a spend cap says which one, and nothing else', async () => {
    const response = await setup({
      turn: { ok: false, error: 'out_of_budget', scope: 'monthly' },
    }).call();
    expect(response.status).toBe(429);
    expect(await response.json()).toStrictEqual({ error: 'out_of_budget', scope: 'monthly' });
  });

  test('only POST is answered, and OPTIONS is the preflight', async () => {
    const { handle, seen } = setup();
    const get = await handle(new Request('https://x/gm', { method: 'GET' }));
    expect(get.status).toBe(405);
    expect(await get.json()).toStrictEqual({ error: 'method_not_allowed' });
    const options = await handle(new Request('https://x/gm', { method: 'OPTIONS' }));
    expect(options.status).toBe(204);
    expect(options.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS');
    expect(seen.jwt).toBeUndefined();
  });

  test('without a token, or with one that is not a bearer of three parts, is unauthorized', async () => {
    for (const headers of [
      {},
      { Authorization: 'Bearer nope' },
      { Authorization: JWT },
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
    const { call, seen } = setup({ user: null });
    expect((await call()).status).toBe(401);
    expect(seen.user).toBeUndefined();
  });

  test('with a body of exactly the limit is read and one byte over is refused', async () => {
    expect(MAX_BODY_BYTES).toBe(16_384);
    const exact = setup();
    const fits = await exact.call({ body: `"${'a'.repeat(MAX_BODY_BYTES - 2)}"` });
    expect(fits.status).toBe(200);
    expect((exact.seen.body as string).length).toBe(MAX_BODY_BYTES - 2);
    const over = setup();
    const response = await over.call({ body: `"${'a'.repeat(MAX_BODY_BYTES - 1)}"` });
    expect(response.status).toBe(413);
    expect(await response.json()).toStrictEqual({ error: 'payload_too_large' });
    expect(over.seen.user).toBeUndefined();
  });

  test('with a body that is not JSON reaches the handler as null', async () => {
    const { call, seen } = setup({ turn: { ok: false, error: 'invalid_request' } });
    const response = await call({ body: '{nope' });
    expect(seen.body).toBeNull();
    expect(response.status).toBe(400);
  });

  test('that makes the handler or the authentication fail answers a generic error', async () => {
    const turn = await setup({ turn: new Error('relation "ai_calls" has a secret') }).call();
    expect(turn.status).toBe(500);
    expect(await turn.text()).toBe('{"error":"unavailable"}');
    const handle = createGmHttpHandler({
      allowedOrigin: ORIGIN,
      authenticate: async () => {
        throw new Error('network down');
      },
      turn: async () => GOOD,
    });
    const response = await handle(
      new Request('https://x/gm', { method: 'POST', headers: { Authorization: `Bearer ${JWT}` } }),
    );
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('{"error":"unavailable"}');
  });
});
