import { describe, expect, test } from 'vitest';
import {
  createServerGameEventStore,
  type ServerGameLogApi,
} from '../../../src/infrastructure/supabase/serverGameLogStore';
import type { NewGameEvent } from '../../../src/server/gamelog/ports';

const ROW = {
  seq: 3,
  actor_kind: 'person',
  actor_user_id: 'u1',
  actor_seat_id: null,
  kind: 'message',
  visibility: 'all',
  body: { style: 'ooc', text: 'x' },
  created_at: '2027-01-01T00:00:00Z',
} as const;

const event: NewGameEvent = {
  campaignId: 'c1',
  actor: { kind: 'person', userId: 'u1' },
  kind: 'message',
  body: { style: 'ooc', text: 'x' },
  visibility: 'all',
  audienceUserId: null,
  requestKey: 'k1',
};

function api(reply: { data?: unknown; error?: { code?: string } | null }) {
  const calls: unknown[] = [];
  const fake: ServerGameLogApi = {
    async rpc(fn, args) {
      calls.push({ fn, args });
      return { data: (reply.data ?? null) as never, error: reply.error ?? null };
    },
  };
  return { fake, calls };
}

describe('append', () => {
  test('calls the function with every field and answers with the projected row', async () => {
    const { fake, calls } = api({ data: { ...ROW, secret: 'no' } });
    expect(await createServerGameEventStore(fake).append(event)).toStrictEqual({
      ok: true,
      event: ROW,
    });
    expect(calls).toStrictEqual([
      {
        fn: 'append_game_event',
        args: {
          p_campaign: 'c1',
          p_actor_kind: 'person',
          p_actor_user: 'u1',
          p_actor_seat: null,
          p_kind: 'message',
          p_visibility: 'all',
          p_audience: null,
          p_body: { style: 'ooc', text: 'x' },
          p_request_key: 'k1',
        },
      },
    ]);
  });

  test('tells a companion by its seat and the AI by neither', async () => {
    const { fake, calls } = api({ data: ROW });
    const store = createServerGameEventStore(fake);
    await store.append({ ...event, actor: { kind: 'companion', seatId: 's1' } });
    await store.append({ ...event, actor: { kind: 'ai_gm' } });
    const args = calls.map((call) => (call as { args: Record<string, unknown> }).args);
    expect([args[0]?.p_actor_user, args[0]?.p_actor_seat]).toStrictEqual([null, 's1']);
    expect([args[1]?.p_actor_user, args[1]?.p_actor_seat]).toStrictEqual([null, null]);
  });

  test.each([
    ['42501', 'forbidden'],
    ['53400', 'rate_limited'],
    ['BD002', 'daily_limit'],
    ['54000', 'campaign_full'],
    ['XX000', 'unavailable'],
  ])('reads the database error %s as %s', async (code, error) => {
    const { fake } = api({ error: { code } });
    expect(await createServerGameEventStore(fake).append(event)).toStrictEqual({
      ok: false,
      error,
    });
  });

  test('is unavailable with an error without a code or with no row', async () => {
    expect(await createServerGameEventStore(api({ error: {} }).fake).append(event)).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    expect(await createServerGameEventStore(api({}).fake).append(event)).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});
