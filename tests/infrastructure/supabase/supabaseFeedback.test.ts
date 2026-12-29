import { describe, expect, test } from 'vitest';
import {
  createSupabaseFeedback,
  type SupabaseFeedbackApi,
} from '../../../src/infrastructure/supabase/supabaseFeedback';

/** Writes down how it is asked and answers `reply` to it all. */
function feedback(reply: unknown) {
  const calls: unknown[] = [];
  const answer = async () => {
    if (reply instanceof Error) throw reply;
    return reply;
  };
  const from = (table: string) => ({
    select: (columns: string) => ({
      order: (...by: unknown[]) => ({
        limit: (count: number) => {
          calls.push([table, columns, ...by, count]);
          return answer();
        },
      }),
    }),
  });
  const rpc = (...args: unknown[]) => {
    calls.push(args);
    return answer();
  };
  return {
    gateway: createSupabaseFeedback({ from, rpc } as unknown as SupabaseFeedbackApi),
    calls,
  };
}
const data = (value: unknown) => ({ data: value, error: null });
const UNKNOWN = { ok: false, error: 'unknown' };
const ROW = {
  id: 'f1',
  kind: 'bug',
  message: 'No abre.',
  created_at: '2026-12-29T10:00:00Z',
  settled_at: null,
  moment: { path: '/' },
};

test('sends the message with the moment, or without it', async () => {
  const { gateway, calls } = feedback(data('f1'));
  const moment = { path: '/' } as never;
  expect(await gateway.send('idea', 'Más mapas', moment)).toStrictEqual({ ok: true, value: null });
  await gateway.send('bug', 'x', null);
  expect(calls).toStrictEqual([
    ['send_feedback', { p_kind: 'idea', p_message: 'Más mapas', p_moment: moment }],
    ['send_feedback', { p_kind: 'bug', p_message: 'x', p_moment: null }],
  ]);
});

test('says why it could not', async () => {
  const send = (reply: unknown) => feedback(reply).gateway.send('bug', 'x', null);
  const failed = (code: string) => ({ data: null, error: { code } });
  expect(await send(failed('54000'))).toStrictEqual({ ok: false, error: 'too_many' });
  expect(await send(failed('23514'))).toStrictEqual(UNKNOWN);
  expect(await send(new TypeError('Failed to fetch'))).toStrictEqual({
    ok: false,
    error: 'network',
  });
});

test('knows who reads them', async () => {
  const { gateway, calls } = feedback(data(true));
  expect(await gateway.isReader()).toStrictEqual({ ok: true, value: true });
  expect(calls).toStrictEqual([['reads_feedback']]);
  expect(await feedback(data('yes')).gateway.isReader()).toStrictEqual({ ok: true, value: false });
});

describe('the list', () => {
  test('is the newest two hundred', async () => {
    const { gateway, calls } = feedback(data([ROW, { ...ROW, id: 'f2', settled_at: 'x' }]));
    const opinion = {
      id: 'f1',
      kind: 'bug',
      message: 'No abre.',
      moment: { path: '/' },
      createdAt: '2026-12-29T10:00:00Z',
      settled: false,
    };
    expect(await gateway.list()).toStrictEqual({
      ok: true,
      value: [opinion, { ...opinion, id: 'f2', settled: true }],
    });
    expect(calls).toStrictEqual([
      [
        'feedback',
        'id, kind, message, created_at, settled_at, moment',
        'created_at',
        { ascending: false },
        200,
      ],
    ]);
  });

  test('is unknown with a row that is not one', async () => {
    expect(await feedback(data([{ ...ROW, kind: 'rant' }])).gateway.list()).toStrictEqual(UNKNOWN);
  });
});

test('settles one, unless the database did not', async () => {
  const { gateway, calls } = feedback(data(true));
  expect(await gateway.settle('f1', true)).toStrictEqual({ ok: true, value: null });
  expect(calls).toStrictEqual([['settle_feedback', { p_id: 'f1', p_settled: true }]]);
  expect(await feedback(data(false)).gateway.settle('f1', true)).toStrictEqual(UNKNOWN);
});

test('removes one, unless the database did not', async () => {
  const { gateway, calls } = feedback(data(true));
  expect(await gateway.remove('f1')).toStrictEqual({ ok: true, value: null });
  expect(calls).toStrictEqual([['delete_feedback', { p_id: 'f1' }]]);
  expect(await feedback(data(false)).gateway.remove('f1')).toStrictEqual(UNKNOWN);
});

test('takes away the rows of the person as they are stored', async () => {
  const { gateway, calls } = feedback(data([ROW]));
  expect(await gateway.exportMine()).toStrictEqual({ ok: true, value: [ROW] });
  expect(calls).toStrictEqual([['export_feedback']]);
  expect(await feedback(data(null)).gateway.exportMine()).toStrictEqual(UNKNOWN);
});
