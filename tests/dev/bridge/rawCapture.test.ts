import { describe, expect, test } from 'vitest';
import { createRawCapture } from '../../../src/dev/bridge/rawCapture';
import type { ClaudeRun } from '../../../src/infrastructure/ai/claudeCodeGameMaster';
import type { OllamaFetch } from '../../../src/infrastructure/ai/ollamaGameMaster';

const init = {
  method: 'POST' as const,
  headers: {},
  body: '{}',
  signal: new AbortController().signal,
};
const done = { exitCode: 0, timedOut: false };

describe('the raw text of a call', () => {
  test('is null when the transport was not used', async () => {
    const capture = createRawCapture();
    expect(await capture.scope(async () => 7)).toStrictEqual({ value: 7, raw: null });
  });

  test('is what `claude` wrote, and the run is passed on untouched', async () => {
    const capture = createRawCapture();
    const seen: unknown[] = [];
    const inner: ClaudeRun = async (args, stdin) => {
      seen.push([args, stdin]);
      return { ...done, stdout: 'out' };
    };
    const run = capture.run(inner);
    const outcome = await capture.scope(() => run(['-p'], 'in'));
    expect(outcome).toStrictEqual({ value: { ...done, stdout: 'out' }, raw: 'out' });
    expect(seen).toStrictEqual([[['-p'], 'in']]);
  });

  test('is the body Ollama answered, which the adapter can still read with its status', async () => {
    const capture = createRawCapture();
    const seen: unknown[] = [];
    const inner: OllamaFetch = async (url, options) => {
      seen.push([url, options]);
      return new Response('body', { status: 503, statusText: 'Busy', headers: { 'x-a': 'b' } });
    };
    const fetchUrl = capture.fetch(inner);
    const { value, raw } = await capture.scope(() => fetchUrl('http://x/api', init));
    expect(raw).toBe('body');
    expect(seen).toStrictEqual([['http://x/api', init]]);
    expect(value.status).toBe(503);
    expect(value.statusText).toBe('Busy');
    expect(value.headers.get('x-a')).toBe('b');
    expect(await value.text()).toBe('body');
  });

  test('keeps the last text when the transport is used twice in one call', async () => {
    const capture = createRawCapture();
    let n = 0;
    const run = capture.run(async () => ({ ...done, stdout: `out${++n}` }));
    const { raw } = await capture.scope(async () => {
      await run([], '');
      await run([], '');
    });
    expect(raw).toBe('out2');
  });

  test('never mixes the texts of two calls at once', async () => {
    const capture = createRawCapture();
    const gate: { open(): void } = { open: () => {} };
    const waiting = new Promise<void>((resolve) => {
      gate.open = resolve;
    });
    const run = capture.run(async (_args, stdin) => {
      if (stdin === 'slow') await waiting;
      return { ...done, stdout: `for ${stdin}` };
    });
    const slow = capture.scope(() => run([], 'slow'));
    const fast = await capture.scope(() => run([], 'fast'));
    gate.open();
    expect(fast.raw).toBe('for fast');
    expect((await slow).raw).toBe('for slow');
  });

  test('is ignored outside a call', async () => {
    const capture = createRawCapture();
    const run = capture.run(async () => ({ ...done, stdout: 'x' }));
    expect(await run([], '')).toStrictEqual({ ...done, stdout: 'x' });
  });
});
