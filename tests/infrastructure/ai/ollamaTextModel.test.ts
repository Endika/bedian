import { describe, expect, test, vi } from 'vitest';
import type { OllamaConfig, OllamaFetch } from '../../../src/infrastructure/ai/ollamaChat';
import { createOllamaTextModel } from '../../../src/infrastructure/ai/ollamaTextModel';

const PROMPT = { system: 'SYSTEM', user: 'USER' };

const config = (over: Partial<OllamaConfig> = {}): OllamaConfig => ({
  model: 'qwen3:4b-instruct',
  url: 'http://127.0.0.1:11434',
  maxOutputTokens: 4096,
  contextTokens: 16384,
  timeoutMs: 5000,
  ...over,
});

const body = (over: Record<string, unknown> = {}) => ({
  model: 'qwen3:4b-instruct',
  message: { role: 'assistant', content: '{"title":"x"}' },
  done: true,
  prompt_eval_count: 120,
  eval_count: 45,
  ...over,
});

const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), { status });

function setup(answer: () => Promise<Response>, over: Partial<OllamaConfig> = {}) {
  const calls: { url: string; init: Parameters<OllamaFetch>[1] }[] = [];
  const model = createOllamaTextModel((url, init) => {
    calls.push({ url, init });
    return answer();
  }, config(over));
  return { calls, model };
}

const answerOf = (response: Response) => setup(async () => response).model.complete(PROMPT);

describe('the request', () => {
  test('posts to /api/chat without streaming, asking for JSON, with the limits as options', async () => {
    const { model, calls } = setup(async () => json(body()));
    await model.complete(PROMPT);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('http://127.0.0.1:11434/api/chat');
    expect(calls[0]?.init.method).toBe('POST');
    expect(calls[0]?.init.headers).toStrictEqual({ 'content-type': 'application/json' });
    expect(JSON.parse(calls[0]?.init.body as string)).toStrictEqual({
      model: 'qwen3:4b-instruct',
      stream: false,
      format: 'json',
      options: { num_predict: 4096, num_ctx: 16384 },
      messages: [
        { role: 'system', content: 'SYSTEM' },
        { role: 'user', content: 'USER' },
      ],
    });
  });
});

describe('the answer', () => {
  test('is the text, with the counts Ollama reports and the model it ran', async () => {
    expect(await answerOf(json(body()))).toStrictEqual({
      ok: true,
      text: '{"title":"x"}',
      usage: {
        inputTokens: 120,
        outputTokens: 45,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        model: 'ollama:qwen3:4b-instruct',
      },
    });
  });

  test('counts zero tokens when Ollama reports none', async () => {
    expect(
      await answerOf(json(body({ prompt_eval_count: undefined, eval_count: 'many' }))),
    ).toMatchObject({ usage: { inputTokens: 0, outputTokens: 0 } });
  });
});

describe('an answer that ended on its own', () => {
  test('is kept', async () => {
    expect(await answerOf(json(body({ done_reason: 'stop' })))).toMatchObject({ ok: true });
  });
});

describe('the failures', () => {
  test('are unavailable on a status that is not ok, or when the request cannot be made', async () => {
    expect(await answerOf(json({}, 404))).toStrictEqual({ ok: false, error: 'unavailable' });
    const refused = setup(async () => {
      throw new TypeError('fetch failed');
    });
    expect(await refused.model.complete(PROMPT)).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });

  test.each([
    ['a body that is not JSON', new Response('no json')],
    ['a body that is not an object', json([])],
    ['no message', json({})],
    ['a message that is not an object', json({ message: 'hi' })],
    ['content that is not text', json({ message: { content: 5 } })],
    ['an answer cut off by the token limit', json(body({ done_reason: 'length' }))],
  ])('are an invalid reply for %s', async (_, response) => {
    expect(await answerOf(response)).toStrictEqual({ ok: false, error: 'invalid_reply' });
  });

  test('are a timeout when nothing comes back in time', async () => {
    vi.useFakeTimers();
    try {
      const hanging = createOllamaTextModel(
        (_url, init) =>
          new Promise((_, reject) => {
            init.signal.addEventListener('abort', () => reject(new Error('aborted')));
          }),
        config({ timeoutMs: 1000 }),
      );
      const result = hanging.complete(PROMPT);
      await vi.advanceTimersByTimeAsync(1000);
      expect(await result).toStrictEqual({ ok: false, error: 'timeout' });
    } finally {
      vi.useRealTimers();
    }
  });
});
