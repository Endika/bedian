import { describe, expect, test } from 'vitest';
import { createRecorder } from '../../../src/application/feedback/recorder';

const START = Date.parse('2026-12-29T10:00:00.000Z');
const URL_BASE = 'https://x.supabase.co';
const CAMPAIGN = 'c1';

const setup = () => {
  let ticks = 0;
  const recorder = createRecorder({ now: () => new Date(START + 5 * ticks++) });
  const ask = (
    path: string,
    answer: unknown,
    { body, status = 200 }: { body?: unknown; status?: number } = {},
  ) =>
    recorder.watch(async () => new Response(JSON.stringify(answer), { status }))(
      `${URL_BASE}${path}`,
      body === undefined ? undefined : { method: 'POST', body: JSON.stringify(body) },
    );
  return { recorder, ask };
};

const events = (campaign: string) => `/rest/v1/game_events?select=seq&campaign_id=eq.${campaign}`;

test('has seen nothing before the first call', () => {
  expect(setup().recorder.seen()).toStrictEqual({
    calls: [],
    errors: [],
    campaignId: null,
    board: null,
    combat: null,
    lines: [],
  });
});

test('a list that is not of the diary leaves no lines', async () => {
  const { recorder, ask } = setup();
  await ask('/rest/v1/maps?campaign_id=eq.c1', [{ seq: 1 }]);
  expect(recorder.seen()).toMatchObject({ campaignId: null, lines: [] });
});

test('an answer that is not JSON leaves nothing to keep', async () => {
  const { recorder } = setup();
  await recorder.watch(async () => new Response('oops'))(`${URL_BASE}/functions/v1/combat/view`);
  expect(recorder.seen().combat).toBeNull();
});

describe('the last calls', () => {
  test('are kept without their query, with what was asked and how it went', async () => {
    const { recorder, ask } = setup();
    await ask(
      '/functions/v1/gm?x=secret',
      { error: 'invalid_reply' },
      { body: { action: 'advance' }, status: 502 },
    );
    await ask('/rest/v1/maps', [1]);
    expect(recorder.seen().calls).toStrictEqual([
      {
        at: '2026-12-29T10:00:00.000Z',
        what: '/functions/v1/gm',
        action: 'advance',
        status: 502,
        ms: 5,
        error: 'invalid_reply',
      },
      {
        at: '2026-12-29T10:00:00.010Z',
        what: '/rest/v1/maps',
        action: null,
        status: 200,
        ms: 5,
        error: null,
      },
    ]);
  });

  test('give the page the same answer, whole', async () => {
    const { ask } = setup();
    const response = await ask('/rest/v1/maps', { a: 1 }, { status: 201 });
    expect([response.status, await response.json()]).toStrictEqual([201, { a: 1 }]);
  });

  test('send what the page sends, as an address, a URL or a request', async () => {
    const { recorder } = setup();
    const sent: unknown[] = [];
    const watched = recorder.watch(async (...args) => {
      sent.push(args);
      return new Response('not json');
    });
    const init = { method: 'POST', body: 'no' };
    const request = new Request(`${URL_BASE}/c`);
    await watched(`${URL_BASE}/a`, init);
    await watched(new URL(`${URL_BASE}/b`));
    await watched(request);
    expect(sent).toStrictEqual([
      [`${URL_BASE}/a`, init],
      [new URL(`${URL_BASE}/b`), undefined],
      [request, undefined],
    ]);
    expect(recorder.seen().calls.map(({ what }) => what)).toStrictEqual(['/a', '/b', '/c']);
  });

  test('never have what was said to sign in', async () => {
    const { recorder, ask } = setup();
    const response = await ask(
      '/auth/v1/token',
      { access_token: 'x' },
      { body: { password: 'p' } },
    );
    expect(await response.json()).toStrictEqual({ access_token: 'x' });
    expect(recorder.seen().calls).toStrictEqual([]);
  });

  test('have the one that got no answer, and the page hears of it', async () => {
    const { recorder } = setup();
    const down = new TypeError('Failed to fetch');
    const watched = recorder.watch(() => Promise.reject(down));
    await expect(watched(`${URL_BASE}/a`, { body: '{"action":7}' })).rejects.toBe(down);
    expect(recorder.seen().calls).toStrictEqual([
      { at: '2026-12-29T10:00:00.000Z', what: '/a', action: null, status: 0, ms: 5, error: null },
    ]);
  });

  test('are twenty-five at most, the newest', async () => {
    const { recorder, ask } = setup();
    for (let index = 0; index < 27; index += 1) await ask(`/${index}`, null);
    const { calls } = recorder.seen();
    expect([calls.length, calls[0]?.what, calls.at(-1)?.what]).toStrictEqual([25, '/2', '/26']);
  });
});

describe('the errors of the browser', () => {
  test('are ten at most, cut short', () => {
    const { recorder } = setup();
    for (let index = 0; index < 12; index += 1)
      recorder.failed(new TypeError(`${index}${'x'.repeat(400)}`));
    const { errors } = recorder.seen();
    expect(errors).toHaveLength(10);
    expect(errors[0]).toStrictEqual({
      at: '2026-12-29T10:00:00.010Z',
      text: `TypeError: 2${'x'.repeat(288)}`,
    });
  });
});

describe('the table', () => {
  test('is the last answer of the board, of the combat and of the diary', async () => {
    const { recorder, ask } = setup();
    await ask(events(CAMPAIGN), [{ seq: 2 }, { seq: 1 }]);
    await ask('/functions/v1/combat/view', { combat: 1 }, { body: { campaignId: CAMPAIGN } });
    await ask('/functions/v1/board/view-as', { version: 3 }, { body: { boardId: 'b' } });
    await ask('/functions/v1/board/view-as', { version: 4 }, { body: { boardId: 'b' } });
    await ask(events(CAMPAIGN), [{ seq: 3 }, { seq: 2, again: true }, 'odd']);
    expect(recorder.seen()).toMatchObject({
      campaignId: CAMPAIGN,
      board: { version: 4 },
      combat: { combat: 1 },
      lines: [{ seq: 1 }, { seq: 2, again: true }, { seq: 3 }],
    });
  });

  test('does not change with a refusal nor with rows that are not a list', async () => {
    const { recorder, ask } = setup();
    await ask('/functions/v1/board/view-as', { version: 4 });
    await ask('/functions/v1/board/view-as', { error: 'conflict' }, { status: 409 });
    await ask(events(CAMPAIGN), { odd: true });
    expect(recorder.seen()).toMatchObject({ campaignId: null, board: { version: 4 }, lines: [] });
  });

  test('forgets the one of before when another is opened', async () => {
    const { recorder, ask } = setup();
    await ask(events(CAMPAIGN), [{ seq: 1 }]);
    await ask('/functions/v1/board/view-as', { version: 4 });
    await ask('/functions/v1/combat/view', { combat: 2 }, { body: { campaignId: 'c2' } });
    expect(recorder.seen()).toMatchObject({
      campaignId: 'c2',
      board: null,
      combat: { combat: 2 },
      lines: [],
    });
    await ask('/functions/v1/combat/view', { combat: 3 });
    await ask('/rest/v1/game_events', [{ seq: 9 }]);
    expect(recorder.seen()).toMatchObject({ campaignId: 'c2', combat: { combat: 3 } });
  });

  test('keeps the thirty newest lines', async () => {
    const { recorder, ask } = setup();
    await ask(
      events(CAMPAIGN),
      Array.from({ length: 40 }, (_, seq) => ({ seq })),
    );
    const { lines } = recorder.seen();
    expect([lines.length, lines[0], lines.at(-1)]).toStrictEqual([30, { seq: 10 }, { seq: 39 }]);
  });
});
