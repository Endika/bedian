import { describe, expect, test } from 'vitest';
import {
  createSupabaseEnding,
  type SupabaseEndingApi,
} from '../../../src/infrastructure/supabase/supabaseEnding';

function ending(reply: unknown) {
  const calls: unknown[] = [];
  const api = {
    async rpc(...call: unknown[]) {
      calls.push(call);
      if (reply instanceof Error) throw reply;
      return reply;
    },
  } as unknown as SupabaseEndingApi;
  return { gateway: createSupabaseEnding(api), calls };
}
const data = (value: unknown) => ({ data: value, error: null });
const error = (code: string) => ({ data: null, error: { code } });

describe('how an adventure stands', () => {
  const stands = { ended: false, beaten: ['wolf'], party: [{ name: 'Kaela', level: 2 }] };

  test('is read from the database', async () => {
    const { gateway, calls } = ending(data(stands));
    expect(await gateway.read('c1')).toStrictEqual({ ok: true, value: stands });
    expect(calls).toStrictEqual([['campaign_ending', { p_campaign: 'c1' }]]);
  });

  test.each([
    [data({ ...stands, beaten: 3 }), 'unknown'],
    [data(null), 'unknown'],
    [error('42501'), 'forbidden'],
    [error('PGRST202'), 'not_ready'],
    [error('XX000'), 'unknown'],
    [{ data: null, error: 'broken' }, 'unknown'],
    [new TypeError('Failed to fetch'), 'network'],
  ])('or why it could not be (%o)', async (reply, why) => {
    expect(await ending(reply).gateway.read('c1')).toStrictEqual({ ok: false, error: why });
  });
});

describe('ending it', () => {
  test.each([
    [
      { changed: true, reason: null, session: 3 },
      { kind: 'done', session: 3 },
    ],
    [
      { changed: true, reason: null, session: null },
      { kind: 'done', session: null },
    ],
    [{ changed: false, reason: 'already_ended', session: null }, { kind: 'already_ended' }],
    [{ changed: false, reason: 'combat_running', session: null }, { kind: 'combat_running' }],
  ])('answers what came of it (%o)', async (reply, outcome) => {
    const { gateway, calls } = ending(data(reply));
    expect(await gateway.end('c1', 250)).toStrictEqual({ ok: true, value: outcome });
    expect(calls).toStrictEqual([['campaign_end', { p_campaign: 'c1', p_xp: 250 }]]);
  });

  test.each([
    [{ changed: false, reason: 'tired' }],
    ['done'],
    [null],
    [{ changed: true, session: 'one' }],
  ])('takes no other answer (%o)', async (reply) => {
    expect(await ending(data(reply)).gateway.end('c1', 1)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});
