import { expect, test } from 'vitest';
import { createFreeReserver } from '../../../src/dev/bridge/freeLedger';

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
