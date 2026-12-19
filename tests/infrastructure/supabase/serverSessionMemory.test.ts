import { describe, expect, test } from 'vitest';
import {
  createSessionMemory,
  MEMORY_SESSIONS,
  type SessionMemoryApi,
} from '../../../src/infrastructure/supabase/serverSessionMemory';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';

type Reply = { data: unknown; error: { code?: string } | null };

function setup(reply: Reply) {
  const steps: unknown[][] = [];
  const step = (...args: unknown[]) => {
    steps.push(args);
  };
  const chain: Record<string, unknown> = {
    eq: (...args: unknown[]) => {
      step('eq', ...args);
      return chain;
    },
    order: (...args: unknown[]) => {
      step('order', ...args);
      return chain;
    },
    limit: (...args: unknown[]) => {
      step('limit', ...args);
      return Promise.resolve(reply);
    },
  };
  const api = {
    from: (table: string) => ({
      select: (columns: string) => {
        step(table, 'select', columns);
        return chain;
      },
    }),
  } as unknown as SessionMemoryApi;
  return { memory: createSessionMemory(api), steps };
}

const ok = (data: unknown): Reply => ({ data, error: null });

describe('the memory of the sessions', () => {
  test('looks at the newest ten ready sessions of the campaign', async () => {
    const { memory, steps } = setup(ok([]));
    await memory.group(CAMPAIGN);
    expect(steps).toStrictEqual([
      ['game_sessions', 'select', 'number, summary'],
      ['eq', 'campaign_id', CAMPAIGN],
      ['eq', 'summary_state', 'ready'],
      ['order', 'number', { ascending: false }],
      ['limit', 10],
    ]);
    expect(MEMORY_SESSIONS).toBe(10);
  });

  test('gives the group only its own summary, oldest first, and skips a session with none', async () => {
    const { memory } = setup(
      ok([
        { number: 3, summary: null },
        { number: 2, summary: 'B' },
        { number: 1, summary: 'A' },
      ]),
    );
    expect(await memory.group(CAMPAIGN)).toStrictEqual([
      { session: 1, text: 'A' },
      { session: 2, text: 'B' },
    ]);
  });

  test('gives the game master its own summary, the one of the group when it has none, oldest first', async () => {
    const { memory, steps } = setup(
      ok([
        { number: 3, summary: null, summary_gm: null },
        { number: 2, summary: 'B', summary_gm: null },
        { number: 1, summary: 'A', summary_gm: 'A+' },
      ]),
    );
    expect(await memory.gm(CAMPAIGN)).toStrictEqual([
      { session: 1, text: 'A+' },
      { session: 2, text: 'B' },
    ]);
    expect(steps[0]).toStrictEqual(['game_sessions', 'select', 'number, summary, summary_gm']);
  });

  test.each([
    ['an error', { data: [], error: { code: 'x' } }],
    ['no answer', ok(null)],
  ])('fails on %s, for either reader', async (_name, reply) => {
    for (const reader of ['group', 'gm'] as const) {
      await expect(setup(reply).memory[reader](CAMPAIGN)).rejects.toThrow(
        'session memory lookup failed',
      );
    }
  });
});
