import { expect, test } from 'vitest';
import { createFreeLedger, createFreeReserver } from '../../../src/dev/bridge/freeLedger';

test('reports no spend for anyone and records nothing', async () => {
  const ledger = createFreeLedger();
  const from = new Date('2026-12-01T00:00:00Z');
  const to = new Date('2026-12-14T00:00:00Z');
  expect(await ledger.spent('user', from, to)).toStrictEqual({ ok: true, microusd: 0 });
  expect(await ledger.spent(null, from, to)).toStrictEqual({ ok: true, microusd: 0 });
  expect(
    await ledger.insert({
      userId: 'u',
      campaignId: null,
      role: 'gm',
      model: 'claude-code',
      inputTokens: 1,
      outputTokens: 1,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costMicrousd: 0,
      durationMs: 5,
    }),
  ).toStrictEqual({ ok: true });
});

test('grants every reservation and settles it without keeping anything', async () => {
  const reserver = createFreeReserver();
  expect(
    await reserver.reserve({
      userId: 'u',
      campaignId: null,
      estimateMicrousd: 10 ** 12,
      limits: { dailyPerPersonMicrousd: 0, monthlyTotalMicrousd: 0 },
    }),
  ).toStrictEqual({ ok: true, id: 'free' });
  expect(
    await reserver.settle('free', {
      userId: 'u',
      campaignId: null,
      role: 'tool',
      model: 'claude-code',
      inputTokens: 1,
      outputTokens: 1,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costMicrousd: 0,
      durationMs: 5,
    }),
  ).toStrictEqual({ ok: true });
});
