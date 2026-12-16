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

const httpError = (body: unknown) => ({
  name: 'FunctionsHttpError',
  context: { json: async () => body },
});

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

  test.each([
    'invalid_request',
    'not_found',
    'human_gm',
    'out_of_budget',
    'unavailable',
    'invalid_reply',
    'timeout',
  ])('reads the code %s of the function', async (code) => {
    const { gateway } = fakeApi({ error: httpError({ error: code }) });
    expect(await gateway.takeTurn(REQUEST)).toStrictEqual({ ok: false, error: code });
  });

  test('does not read anything else the function says', async () => {
    const { gateway } = fakeApi({ error: httpError({ error: 'unauthorized', scope: 'daily' }) });
    expect(await gateway.takeTurn(REQUEST)).toStrictEqual({ ok: false, error: 'unknown' });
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

describe('takeCompanionTurn', () => {
  const COMPANION = { ...REQUEST, companionId: '0f8fad5b-d9cb-469f-a165-70867728950e' };

  test('calls gm with the companion action, the ids and the input, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: GOOD });
    const reply = await gateway.takeCompanionTurn({
      ...COMPANION,
      input: 'Entramos.',
      extra: 1,
    } as never);
    expect(calls).toStrictEqual([
      {
        name: 'gm',
        body: {
          action: 'companion-turn',
          campaignId: 'c',
          boardId: 'b',
          companionId: COMPANION.companionId,
          input: 'Entramos.',
        },
      },
    ]);
    expect(reply).toStrictEqual({ ok: true, value: { ...GOOD, refused: false } });
  });

  test('leaves the input out when there is none', async () => {
    const { gateway, calls } = fakeApi({ data: GOOD });
    await gateway.takeCompanionTurn(COMPANION);
    expect(calls[0]?.body).toStrictEqual({
      action: 'companion-turn',
      campaignId: 'c',
      boardId: 'b',
      companionId: COMPANION.companionId,
    });
  });

  test('carries the spend cap that was hit', async () => {
    expect(
      await fakeApi({
        error: httpError({ error: 'out_of_budget', scope: 'monthly' }),
      }).gateway.takeTurn({ campaignId: 'c', boardId: 'b' }),
    ).toStrictEqual({ ok: false, error: 'out_of_budget', scope: 'monthly' });
  });

  test('reads the failures as a turn does', async () => {
    expect(
      await fakeApi({ error: httpError({ error: 'out_of_budget' }) }).gateway.takeCompanionTurn(
        COMPANION,
      ),
    ).toStrictEqual({ ok: false, error: 'out_of_budget' });
    expect(await fakeApi({ data: {} }).gateway.takeCompanionTurn(COMPANION)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});
