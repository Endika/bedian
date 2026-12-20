import { describe, expect, test } from 'vitest';
import { emptyFog } from '../../../src/domain/board/fog/FogMemory';
import type { GridMap } from '../../../src/domain/board/GridMap';
import {
  createServerSearchStore,
  type ServerSearchApi,
} from '../../../src/infrastructure/supabase/serverSearchStore';
import type { SearchWrite } from '../../../src/server/board/ports';
import { openMap } from '../../domain/board/moveFixtures';

const BOARD = 'b0000000-0000-4000-8000-000000000001';
const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const TOKEN = 'a0000000-0000-4000-8000-000000000001';
const KEY = 'e0000000-0000-4000-8000-000000000001';

type Reply = { data: unknown; error: { code?: string } | null };

function setup(reply: Reply) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const api = {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args });
      return reply;
    },
  } as unknown as ServerSearchApi;
  return { store: createServerSearchStore(api), calls };
}

const search = (overrides: Partial<SearchWrite> = {}): SearchWrite => ({
  campaignId: CAMPAIGN,
  boardId: BOARD,
  boardVersion: 7,
  requestKey: KEY,
  tokenId: TOKEN,
  events: [
    {
      actor: { kind: 'person', userId: 'u1' },
      kind: 'combat_roll',
      visibility: 'all',
      body: { what: 'check' },
    },
  ],
  marks: [{ zoneId: 'losa', score: 12, dc: 15 }],
  found: false,
  ...overrides,
});

describe('writing a search', () => {
  test('sends the line, the marks and the version outside a combat, and nothing of a turn or a door', async () => {
    const { store, calls } = setup({ data: { applied: true, board_version: 9 }, error: null });
    expect(await store.write(search())).toStrictEqual({ ok: true, version: 9 });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.fn).toBe('board_search');
    expect(calls[0]?.args).toStrictEqual({
      p_campaign: CAMPAIGN,
      p_board: BOARD,
      p_board_version: 7,
      p_request_key: KEY,
      p_token_id: TOKEN,
      p_events: [
        {
          actor_kind: 'person',
          actor_user_id: 'u1',
          actor_seat_id: null,
          kind: 'combat_roll',
          visibility: 'all',
          audience_user_id: null,
          body: { what: 'check' },
        },
      ],
      p_marks: [{ zone_id: 'losa', score: 12, dc: 15 }],
      p_bump: false,
    });
  });

  test('sends the turn and what it spends in a combat', async () => {
    const { store, calls } = setup({ data: { applied: true, board_version: 9 }, error: null });
    await store.write(
      search({
        found: true,
        turn: {
          combatId: 'c1',
          round: 2,
          position: 3,
          spent: [{ tokenId: TOKEN, actionUsed: true }],
        },
      }),
    );
    expect(calls[0]?.args).toMatchObject({
      p_bump: true,
      p_combat: 'c1',
      p_round: 2,
      p_position: 3,
      p_spent: [{ token_id: TOKEN, action_used: true }],
    });
  });

  test('sends the map with the doors it found, as the player is shown it, and what the party sees', async () => {
    const { store, calls } = setup({ data: { applied: true, board_version: 9 }, error: null });
    const whole: GridMap = {
      ...openMap(4, 4),
      fog: false,
      zones: [{ id: 'losa', kind: 'secret', name: 'losa', dc: 10, skillId: null, cells: [0] }],
    };
    const shown: GridMap = { ...whole, zones: [] };
    await store.write(
      search({
        doors: { whole, shown, sight: { explored: emptyFog(4, 4), seen: [TOKEN] } },
      }),
    );
    const args = calls[0]?.args ?? {};
    expect(args).toMatchObject({ p_schema_version: expect.any(Number), p_seen: [TOKEN] });
    expect(typeof args.p_explored).toBe('string');
    expect(args.p_snapshot).not.toStrictEqual(args.p_secret);
  });

  test.each(['replayed', 'stale', 'turn_moved', 'combat_running'] as const)(
    'says %s when the database writes nothing for it',
    async (reason) => {
      const { store } = setup({ data: { applied: false, reason }, error: null });
      expect(await store.write(search())).toStrictEqual({ ok: false, reason });
    },
  );

  test.each([
    { data: null, error: { code: '40001' } },
    { data: { applied: true, board_version: 3 }, error: { code: '40001' } },
    { data: null, error: null },
    { data: { applied: false, reason: 'other' }, error: null },
  ])('fails when the database answers %j', async (reply) => {
    const { store } = setup(reply);
    await expect(store.write(search())).rejects.toThrow('search write failed');
  });
});
