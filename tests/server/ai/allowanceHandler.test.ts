import { describe, expect, test } from 'vitest';
import { createAllowanceHandler } from '../../../src/server/ai/allowanceHandler';

const setup = (mine: number | null, all: number | null) => {
  const asked: unknown[] = [];
  const handle = createAllowanceHandler({
    spent: {
      async between(userId, from, to) {
        asked.push([userId, from.toISOString(), to.toISOString()]);
        return userId === null ? all : mine;
      },
    },
    budget: { dailyPerPersonMicrousd: 2000, monthlyTotalMicrousd: 10_000 },
    clock: { now: () => new Date('2026-12-28T15:00:00.000Z') },
    turnMicrousd: 50,
  });
  return { handle, asked };
};

describe('what a person has spent of the AI', () => {
  test('is of their own day, and says when it renews', async () => {
    const { handle, asked } = setup(700, 9950);
    expect(await handle('ana')).toStrictEqual({
      ok: true,
      spentPercent: 35,
      renewsAt: '2026-12-29T00:00:00.000Z',
      monthSpent: false,
    });
    expect(asked).toStrictEqual([
      ['ana', '2026-12-28T00:00:00.000Z', '2026-12-29T00:00:00.000Z'],
      [null, '2026-12-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z'],
    ]);
  });

  test('tells when the month of everybody has no room for a turn', async () => {
    expect(await setup(0, 9951).handle('ana')).toMatchObject({
      spentPercent: 0,
      monthSpent: true,
    });
  });

  test('is not made up when a sum cannot be read', async () => {
    const unavailable = { ok: false, error: 'unavailable' };
    expect(await setup(null, 0).handle('ana')).toStrictEqual(unavailable);
    expect(await setup(0, null).handle('ana')).toStrictEqual(unavailable);
  });
});
