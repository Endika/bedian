import { describe, expect, test } from 'vitest';
import {
  createSupabaseGameLog,
  type SupabaseGameLogApi,
} from '../../../src/infrastructure/supabase/supabaseGameLog';

const api = (reply: { data?: unknown; error?: unknown } | { throws: unknown }) => {
  const calls: string[] = [];
  const fake: SupabaseGameLogApi = {
    async rpc(fn) {
      calls.push(fn);
      if ('throws' in reply) throw reply.throws;
      return { data: reply.data ?? null, error: reply.error ?? null };
    },
  };
  return { fake, calls };
};

describe('exportMine', () => {
  test('returns the rows as stored', async () => {
    const { fake, calls } = api({ data: [{ seq: 1 }, { seq: 2 }] });
    expect(await createSupabaseGameLog(fake).exportMine()).toStrictEqual({
      ok: true,
      value: [{ seq: 1 }, { seq: 2 }],
    });
    expect(calls).toStrictEqual(['export_game_events']);
  });

  test('accepts an empty record', async () => {
    expect(await createSupabaseGameLog(api({ data: [] }).fake).exportMine()).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test.each([
    ['null', null],
    ['an object', {}],
    ['a row that is not an object', [1]],
    ['a null row', [null]],
  ])('is unknown when the answer is %s', async (_name, data) => {
    expect(await createSupabaseGameLog(api({ data }).fake).exportMine()).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('is unknown when the database refuses', async () => {
    const { fake } = api({ error: { code: '42501' } });
    expect(await createSupabaseGameLog(fake).exportMine()).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('is network when the request never arrives', async () => {
    expect(
      await createSupabaseGameLog(
        api({ error: new TypeError('Failed to fetch') }).fake,
      ).exportMine(),
    ).toStrictEqual({ ok: false, error: 'network' });
    expect(
      await createSupabaseGameLog(
        api({ throws: new TypeError('Failed to fetch') }).fake,
      ).exportMine(),
    ).toStrictEqual({ ok: false, error: 'network' });
  });
});
