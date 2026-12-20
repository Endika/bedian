import { describe, expect, test } from 'vitest';
import {
  BEGUN_FILTER,
  createServerStoryLog,
  type ServerStoryApi,
} from '../../../src/infrastructure/supabase/serverStoryLog';

function fakeApi(reply: { data: { seq: number }[] | null; error: { code?: string } | null }) {
  const calls: unknown[][] = [];
  const api: ServerStoryApi = {
    from(table) {
      calls.push(['from', table]);
      return {
        select(columns) {
          calls.push(['select', columns]);
          return {
            eq(column, value) {
              calls.push(['eq', column, value]);
              return {
                or(filter) {
                  calls.push(['or', filter]);
                  return {
                    async limit(count) {
                      calls.push(['limit', count]);
                      return reply;
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };
  return { log: createServerStoryLog(api), calls };
}

describe('begun', () => {
  test('looks for one line of the story in the campaign', async () => {
    const { log, calls } = fakeApi({ data: [], error: null });
    expect(await log.begun('c1')).toBe(false);
    expect(calls).toStrictEqual([
      ['from', 'game_events'],
      ['select', 'seq'],
      ['eq', 'campaign_id', 'c1'],
      ['or', BEGUN_FILTER],
      ['limit', 1],
    ]);
  });

  test('counts what the game master tells and what a person does or says in character, not out of it', () => {
    expect(BEGUN_FILTER).toBe(
      'kind.in.(narration,speech),and(kind.eq.message,body->>style.in.(action,speech))',
    );
  });

  test('is true when a line is found', async () => {
    expect(await fakeApi({ data: [{ seq: 4 }], error: null }).log.begun('c1')).toBe(true);
  });

  test.each([
    { data: null, error: { code: '42501' } },
    { data: null, error: null },
  ])('throws when the lookup fails: %j', async (reply) => {
    await expect(fakeApi(reply).log.begun('c1')).rejects.toThrow('story lookup failed');
  });
});
