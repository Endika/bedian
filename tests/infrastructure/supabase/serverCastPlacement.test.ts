import { describe, expect, test } from 'vitest';
import {
  createServerCastPlacement,
  type ServerCampaignBoardsApi,
} from '../../../src/infrastructure/supabase/serverCampaignBoards';

type Reply = { data: unknown; error: { code?: string } | null };

function placementApi(cast: Reply, boards: Reply) {
  const calls: unknown[][] = [];
  const api = {
    from: (table: string) => {
      calls.push(['from', table]);
      const query: Record<string, unknown> = {};
      query.select = (...args: unknown[]) => {
        calls.push(['select', ...args]);
        return query;
      };
      query.eq = (...args: unknown[]) => {
        calls.push(['eq', ...args]);
        return table === 'boards' ? Promise.resolve(boards) : query;
      };
      query.order = async (...args: unknown[]) => {
        calls.push(['order', ...args]);
        return cast;
      };
      return query;
    },
  } as unknown as ServerCampaignBoardsApi;
  return { api, calls };
}

const CAST = [{ character_id: 'ch1' }, { character_id: 'ch2' }, { character_id: 'ch3' }];
const NONE: Reply = { data: [], error: null };

describe('the cast that stands on no board', () => {
  test('asks for the seats of the campaign in the order they were cast, and for the tokens of its boards', async () => {
    const { api, calls } = placementApi(NONE, NONE);
    await createServerCastPlacement(api).unplacedIn('c1');
    expect(calls).toStrictEqual([
      ['from', 'seat_characters'],
      ['select', 'character_id, campaign_seats!inner(campaign_id)'],
      ['eq', 'campaign_seats.campaign_id', 'c1'],
      ['order', 'created_at', { ascending: true }],
      ['from', 'boards'],
      ['select', 'tokens!tokens_board_id_fkey(character_id)'],
      ['eq', 'campaign_id', 'c1'],
    ]);
  });

  test('lists the cast that has no token on any board, in the order of the seats', async () => {
    const { api } = placementApi(
      { data: CAST, error: null },
      {
        data: [{ tokens: [{ character_id: 'ch2' }, { character_id: null }] }, { tokens: [] }],
        error: null,
      },
    );
    expect(await createServerCastPlacement(api).unplacedIn('c1')).toStrictEqual(['ch1', 'ch3']);
  });

  test.each([
    ['an error reading the seats', { data: CAST, error: { code: 'X' } }, NONE],
    ['no answer for the seats', { data: null, error: null }, NONE],
    [
      'an error reading the boards',
      { data: CAST, error: null },
      { data: [], error: { code: 'X' } },
    ],
    ['no answer for the boards', { data: CAST, error: null }, { data: null, error: null }],
  ])('fails loudly on %s, so nobody is placed from a guess', async (_name, cast, boards) => {
    const { api } = placementApi(cast, boards);
    await expect(createServerCastPlacement(api).unplacedIn('c1')).rejects.toThrow(
      'cast placement lookup failed',
    );
  });
});
