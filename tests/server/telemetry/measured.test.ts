import { expect, test } from 'vitest';
import type { SpendReserver } from '../../../src/server/ai/ports';
import {
  measuredCall,
  measuredLog,
  measuredReserver,
} from '../../../src/server/telemetry/measured';
import type { TelemetryEvent } from '../../../src/server/telemetry/Telemetry';

function listening() {
  const events: TelemetryEvent[] = [];
  return { events, telemetry: { report: (event: TelemetryEvent) => events.push(event) } };
}

const CALL = {
  userId: 'person',
  campaignId: 'campaign',
  role: 'tool' as const,
  model: 'sonnet',
  inputTokens: 10,
  outputTokens: 5,
  cacheReadTokens: 3,
  cacheWriteTokens: 2,
  costMicrousd: 900,
  durationMs: 1200,
};
const REQUEST = {
  userId: 'person',
  campaignId: 'campaign',
  estimateMicrousd: 1,
  limits: { dailyPerPersonMicrousd: 1, monthlyTotalMicrousd: 1 },
};

test('a settled call is measured by its task, without the person or the campaign', async () => {
  const { events, telemetry } = listening();
  const settled: unknown[] = [];
  const reserver: SpendReserver = {
    reserve: async () => ({ ok: true, id: 'booking' }),
    settle: async (...call) => {
      settled.push(call);
      return { ok: false, error: 'unavailable' };
    },
  };
  const measured = measuredReserver(reserver, telemetry, 'map');

  expect(await measured.reserve(REQUEST)).toStrictEqual({ ok: true, id: 'booking' });
  expect(events).toStrictEqual([]);
  expect(await measured.settle('booking', CALL)).toStrictEqual({ ok: false, error: 'unavailable' });
  expect(settled).toStrictEqual([['booking', CALL]]);
  const { userId, campaignId, role, ...numbers } = CALL;
  expect(events).toStrictEqual([{ kind: 'ai_call', task: 'map', ...numbers }]);
});

test('a call that a cap refuses is a failure of its task', async () => {
  const { events, telemetry } = listening();
  const refusal = { ok: false, error: 'out_of_budget', scope: 'daily' } as const;
  const reserver: SpendReserver = {
    reserve: async () => refusal,
    settle: async () => ({ ok: true }),
  };
  expect(await measuredReserver(reserver, telemetry, 'gm').reserve(REQUEST)).toBe(refusal);
  expect(events).toStrictEqual([{ kind: 'ai_failure', task: 'gm', code: 'out_of_budget' }]);
});

test('an answer of the model is only told when it is a failure', async () => {
  const { events, telemetry } = listening();
  const call = measuredCall(
    async (works: boolean) =>
      works ? { ok: true as const, text: 'secret' } : { ok: false as const, error: 'timeout' },
    telemetry,
    'summary',
  );
  expect(await call(true)).toStrictEqual({ ok: true, text: 'secret' });
  expect(events).toStrictEqual([]);
  expect(await call(false)).toStrictEqual({ ok: false, error: 'timeout' });
  expect(events).toStrictEqual([{ kind: 'ai_failure', task: 'summary', code: 'timeout' }]);
});

test('a line of the log is told by its code, never by its detail', () => {
  const { events, telemetry } = listening();
  const lines: string[] = [];
  const log = measuredLog((line) => lines.push(line), telemetry);
  log('summary_threw');
  log('narration_refused: said\nby: someone');
  expect(lines).toStrictEqual(['summary_threw', 'narration_refused: said\nby: someone']);
  expect(events).toStrictEqual([
    { kind: 'notice', code: 'summary_threw' },
    { kind: 'notice', code: 'narration_refused' },
  ]);
});
