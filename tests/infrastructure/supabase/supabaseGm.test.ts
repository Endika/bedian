import { describe, expect, test } from 'vitest';
import {
  createSupabaseGm,
  type SupabaseGmApi,
} from '../../../src/infrastructure/supabase/supabaseGm';

type Reply = { data?: unknown; error?: unknown } | { throws: unknown };

function fakeApi(reply: Reply) {
  const calls: { name: string; body: object }[] = [];
  const api: SupabaseGmApi = {
    functions: {
      async invoke(name, options) {
        calls.push({ name, body: options.body });
        if ('throws' in reply) throw reply.throws;
        return { data: reply.data ?? null, error: reply.error ?? null };
      },
    },
  };
  return { gateway: createSupabaseGm(api), calls };
}

const GOOD = {
  actor: 'ia',
  steps: 1,
  stop: 'done',
  blocks: [{ kind: 'narration', text: 'Hi' }],
  spoke: [],
  tools: [],
};

const REQUEST = { campaignId: 'c', boardId: 'b' };

describe('takeTurn', () => {
  test('calls gm with the ids and the input, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: GOOD });
    const reply = await gateway.takeTurn({ ...REQUEST, input: 'Entramos.', extra: 1 } as never);
    expect(calls).toStrictEqual([
      { name: 'gm', body: { campaignId: 'c', boardId: 'b', input: 'Entramos.' } },
    ]);
    expect(reply).toStrictEqual({ ok: true, value: { ...GOOD, refused: false } });
  });

  test('leaves the input out when there is none', async () => {
    const { gateway, calls } = fakeApi({ data: GOOD });
    await gateway.takeTurn(REQUEST);
    expect(calls[0]?.body).toStrictEqual({ campaignId: 'c', boardId: 'b' });
  });

  test('does not trust an answer that is not a turn', async () => {
    for (const data of [null, {}, { ...GOOD, actor: 'x' }]) {
      expect(await fakeApi({ data }).gateway.takeTurn(REQUEST)).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test('a request that never arrived is network, whether it is returned or thrown', async () => {
    const returned = fakeApi({ error: { name: 'FunctionsFetchError' } });
    expect(await returned.gateway.takeTurn(REQUEST)).toStrictEqual({ ok: false, error: 'network' });
    const thrown = fakeApi({ throws: new TypeError('offline') });
    expect(await thrown.gateway.takeTurn(REQUEST)).toStrictEqual({ ok: false, error: 'network' });
  });

  test('anything else that goes wrong is unknown', async () => {
    expect(await fakeApi({ error: new Error('x') }).gateway.takeTurn(REQUEST)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(await fakeApi({ throws: new Error('x') }).gateway.takeTurn(REQUEST)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('openStory', () => {
  test('asks gm to open with the campaign and nothing else, and reads how much it narrated', async () => {
    const { gateway, calls } = fakeApi({ data: { narrated: 2, extra: true } });
    expect(await gateway.openStory('c')).toStrictEqual({ ok: true, value: { narrated: 2 } });
    expect(calls).toStrictEqual([{ name: 'gm', body: { action: 'open', campaignId: 'c' } }]);
  });

  test('asks for the arrival with the line that asked for the map', async () => {
    const { gateway, calls } = fakeApi({ data: { narrated: 1 } });
    expect(await gateway.tellArrival('c', 7)).toStrictEqual({ ok: true, value: { narrated: 1 } });
    expect(calls).toStrictEqual([
      { name: 'gm', body: { action: 'open', campaignId: 'c', arrival: 7 } },
    ]);
    expect(await fakeApi({ data: {} }).gateway.tellArrival('c', 7)).toMatchObject({ ok: false });
  });

  test('does not trust an answer that does not say how much was narrated', async () => {
    for (const data of [null, {}, { narrated: '2' }, { narrated: 1.5 }]) {
      expect(await fakeApi({ data }).gateway.openStory('c')).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test('a request that never arrived is network, and anything else is unknown', async () => {
    expect(
      await fakeApi({ throws: new TypeError('offline') }).gateway.openStory('c'),
    ).toStrictEqual({ ok: false, error: 'network' });
    expect(await fakeApi({ throws: new Error('x') }).gateway.openStory('c')).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('allowance', () => {
  const SPENT = { spentPercent: 35, renewsAt: '2026-12-29T00:00:00.000Z', monthSpent: false };

  test('asks gm how much is spent and reads it', async () => {
    const { gateway, calls } = fakeApi({ data: SPENT });
    expect(await gateway.allowance()).toStrictEqual({ ok: true, value: SPENT });
    expect(calls).toStrictEqual([{ name: 'gm', body: { action: 'allowance' } }]);
  });

  test('does not trust an answer with anything missing', async () => {
    for (const key of Object.keys(SPENT)) {
      const data = { ...SPENT, [key]: null };
      expect(await fakeApi({ data }).gateway.allowance()).toMatchObject({ ok: false });
    }
  });
});
