import { describe, expect, test } from 'vitest';
import type { GameMasterAI, GameMasterResult } from '../../../src/application/ai/GameMasterAI';
import {
  createCallRecorder,
  HAIKU_MODEL,
  MAX_RECORDED_CALLS,
  SONNET_MODEL,
} from '../../../src/dev/bridge/callRecorder';
import { createRawCapture } from '../../../src/dev/bridge/rawCapture';
import { PRICES } from '../../../src/domain/ai/CostLedger';

const request = {
  role: 'gm' as const,
  context: [
    { kind: 'rules' as const, content: 'R', cacheable: true },
    { kind: 'scene' as const, content: 'S', cacheable: false },
  ],
  tools: [
    { name: 'roll', description: 'd1', args: {} },
    { name: 'say', description: 'd2', args: {} },
  ],
};
const usage = {
  inputTokens: 1000,
  outputTokens: 200,
  cacheReadTokens: 3000,
  cacheWriteTokens: 400,
  model: 'claude-code',
};
const turn: GameMasterResult = {
  ok: true,
  turn: {
    narration: [{ kind: 'narration', text: 'Hola' }],
    toolCalls: [{ id: 't', name: 'roll', arguments: {} }],
    usage,
  },
};

function setup(answer: GameMasterResult | (() => GameMasterResult) = turn, times = [1000, 1250]) {
  const capture = createRawCapture();
  const run = capture.run(async () => ({ exitCode: 0, stdout: 'RAW', timedOut: false }));
  const clock = [...times];
  const recorder = createCallRecorder({
    capture,
    now: () => clock.shift() ?? 0,
    model: 'ollama:m',
  });
  const inner: GameMasterAI = {
    async takeTurn() {
      await run([], '');
      return typeof answer === 'function' ? answer() : answer;
    },
  };
  return { gm: recorder.record(inner), recorder };
}

describe('the call recorder', () => {
  test('passes the answer on and records the call with everything of it', async () => {
    const { gm, recorder } = setup();
    expect(await gm.takeTurn(request)).toBe(turn);
    expect(PRICES.models[SONNET_MODEL]).toBeDefined();
    expect(PRICES.models[HAIKU_MODEL]).toBeDefined();
    expect(recorder.list()).toStrictEqual([
      {
        id: 1,
        at: '1970-01-01T00:00:01.000Z',
        model: 'claude-code',
        durationMs: 250,
        request: { context: request.context, tools: ['roll', 'say'] },
        result: {
          ok: true,
          narration: [{ kind: 'narration', text: 'Hola' }],
          toolCalls: [{ id: 't', name: 'roll', arguments: {} }],
        },
        usage,
        raw: 'RAW',
        // Sonnet: 1000 x 3.3 + 200 x 16.5 + 3000 x 0.33 + 400 x 4.125 thousandths of a micro-USD.
        estimate: { sonnet: 9240, haiku: 3080 },
      },
    ]);
  });

  test('records a failure with its code, no usage, the configured model and no price', async () => {
    const { gm, recorder } = setup({ ok: false, error: 'timeout' }, [5, 9]);
    await gm.takeTurn(request);
    expect(recorder.list()[0]).toMatchObject({
      model: 'ollama:m',
      durationMs: 4,
      result: { ok: false, error: 'timeout' },
      usage: null,
      raw: 'RAW',
      estimate: { sonnet: null, haiku: null },
    });
  });

  test('has no price for usage that cannot be priced', async () => {
    const { gm, recorder } = setup({
      ok: true,
      turn: { ...turn.turn, usage: { ...usage, inputTokens: -1 } },
    });
    await gm.takeTurn(request);
    expect(recorder.list()[0]?.estimate).toStrictEqual({ sonnet: null, haiku: null });
  });

  test('records null as the raw text when the transport said nothing', async () => {
    const capture = createRawCapture();
    const recorder = createCallRecorder({ capture, now: () => 0, model: 'm' });
    await recorder
      .record({ takeTurn: async () => ({ ok: false, error: 'unavailable' }) })
      .takeTurn(request);
    expect(recorder.list()[0]?.raw).toBeNull();
  });

  test('copies the request blocks, so a later change to them does not rewrite the record', async () => {
    const { gm, recorder } = setup();
    const blocks = [{ kind: 'turns' as const, content: 'T', cacheable: false }];
    await gm.takeTurn({ role: 'gm', context: blocks, tools: [] });
    const first = blocks[0];
    if (first) first.content = 'changed';
    expect(recorder.list()[0]?.request.context[0]?.content).toBe('T');
  });

  test('lists the newest first, with ids that count up', async () => {
    const { gm, recorder } = setup();
    await gm.takeTurn(request);
    await gm.takeTurn(request);
    expect(recorder.list().map((call) => call.id)).toStrictEqual([2, 1]);
  });

  test('keeps exactly the last 200 calls', async () => {
    const { gm, recorder } = setup();
    for (let i = 0; i < MAX_RECORDED_CALLS; i++) await gm.takeTurn(request);
    expect(recorder.list()).toHaveLength(200);
    expect(recorder.list()[199]?.id).toBe(1);
    await gm.takeTurn(request);
    expect(recorder.list()).toHaveLength(200);
    expect(recorder.list()[0]?.id).toBe(201);
    expect(recorder.list()[199]?.id).toBe(2);
  });

  test('clearing empties the list and the ids go on', async () => {
    const { gm, recorder } = setup();
    await gm.takeTurn(request);
    recorder.clear();
    expect(recorder.list()).toStrictEqual([]);
    await gm.takeTurn(request);
    expect(recorder.list().map((call) => call.id)).toStrictEqual([2]);
  });

  test('a list handed out is a copy', async () => {
    const { gm, recorder } = setup();
    await gm.takeTurn(request);
    recorder.list().pop();
    expect(recorder.list()).toHaveLength(1);
  });
});
