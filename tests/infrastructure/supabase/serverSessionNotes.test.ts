import { describe, expect, test } from 'vitest';
import {
  createServerSessionNotes,
  type ServerNotesApi,
} from '../../../src/infrastructure/supabase/serverSessionNotes';

const CAMPAIGN = '11111111-1111-4111-8111-111111111111';
const LEASE = '22222222-2222-4222-8222-222222222222';
const SESSION = '33333333-3333-4333-8333-333333333333';
const ROW = { lease_id: LEASE, session_id: SESSION, text: 'Antes.', from_seq: 5, to_seq: 40 };
const CLAIM = { leaseId: LEASE, sessionId: SESSION, notes: 'Antes.', fromSeq: 5, toSeq: 40 };

function setup(data: unknown, error: { code?: string } | null = null) {
  const calls: unknown[] = [];
  const api: ServerNotesApi = {
    rpc: (fn: string, args: unknown) => {
      calls.push([fn, args]);
      return Promise.resolve({ data, error });
    },
  };
  return { store: createServerSessionNotes(api), calls };
}

describe('the notes of a session in the database', () => {
  test('are taken when enough was said, with the stretch to add', async () => {
    const { store, calls } = setup(ROW);
    expect(await store.claim(CAMPAIGN, 150)).toStrictEqual(CLAIM);
    expect(calls).toStrictEqual([
      [
        'claim_session_notes',
        { p_campaign: CAMPAIGN, p_min_chars: 8000, p_max_chars: 40_000, p_lease_seconds: 150 },
      ],
    ]);
  });

  test('are nobody’s work when there is nothing to do', async () => {
    expect(await setup(null).store.claim(CAMPAIGN, 150)).toBeNull();
  });

  test.each([
    ['no object', 'x'],
    ['no lease', { ...ROW, lease_id: null }],
    ['no session', { ...ROW, session_id: null }],
    ['no text', { ...ROW, text: null }],
    ['no start', { ...ROW, from_seq: null }],
    ['no end', { ...ROW, to_seq: null }],
  ])('are refused with %s', async (_, row) => {
    await expect(setup(row).store.claim(CAMPAIGN, 150)).rejects.toThrow(
      'session notes call failed',
    );
  });

  test('are stored under their lease, up to the last line they tell of', async () => {
    const { store, calls } = setup(true);
    await store.finish(CLAIM, 'Después.');
    expect(calls).toStrictEqual([
      [
        'finish_session_notes',
        { p_session: SESSION, p_lease: LEASE, p_text: 'Después.', p_up_to: 40 },
      ],
    ]);
  });

  test('fail when the database does', async () => {
    const { store } = setup(null, { code: 'XX000' });
    await expect(store.finish(CLAIM, 'x')).rejects.toThrow('session notes call failed');
  });
});
