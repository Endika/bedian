import { describe, expect, test, vi } from 'vitest';
import type { GameMasterRequest } from '../../../src/application/ai/GameMasterAI';
import type { GmTool } from '../../../src/application/ai/toolSpec';
import { buildPrompt, replySchema } from '../../../src/infrastructure/ai/jsonReply';
import type { OllamaConfig, OllamaFetch } from '../../../src/infrastructure/ai/ollamaChat';
import { createOllamaGameMaster } from '../../../src/infrastructure/ai/ollamaGameMaster';

const end: GmTool = { name: 'end', description: 'End it', args: {} };

const config = (over: Partial<OllamaConfig> = {}): OllamaConfig => ({
  model: 'qwen3:4b-instruct',
  url: 'http://127.0.0.1:11434',
  maxOutputTokens: 700,
  contextTokens: 9000,
  timeoutMs: 5000,
  ...over,
});

const request = (over: Partial<GameMasterRequest> = {}): GameMasterRequest => ({
  role: 'gm',
  context: [
    { kind: 'rules', content: 'R', cacheable: true },
    { kind: 'scene', content: 'S', cacheable: false },
  ],
  tools: [end],
  ...over,
});

const REPLY = { narration: [{ kind: 'narration', text: 'Hola' }], toolCalls: [] };

const body = (over: Record<string, unknown> = {}) => ({
  model: 'qwen3:4b-instruct',
  message: { role: 'assistant', content: JSON.stringify(REPLY) },
  done: true,
  prompt_eval_count: 120,
  eval_count: 45,
  ...over,
});

const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), { status });

type Call = { url: string; init: Parameters<OllamaFetch>[1] };

function setup(answer: () => Promise<Response>, over: Partial<OllamaConfig> = {}) {
  const calls: Call[] = [];
  const fetchUrl: OllamaFetch = (url, init) => {
    calls.push({ url, init });
    return answer();
  };
  return { calls, master: createOllamaGameMaster(fetchUrl, config(over)) };
}

const turnOf = (response: Response) => setup(async () => response).master.takeTurn(request());

describe('the request', () => {
  test('posts to /api/chat without streaming, with the reply schema as the format and the limits as options', async () => {
    const { master, calls } = setup(async () => json(body()));
    await master.takeTurn(request());
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('http://127.0.0.1:11434/api/chat');
    expect(calls[0]?.init.method).toBe('POST');
    expect(calls[0]?.init.headers).toStrictEqual({ 'content-type': 'application/json' });
    const { system, user } = buildPrompt(request().context, [end]);
    expect(JSON.parse(calls[0]?.init.body as string)).toStrictEqual({
      model: 'qwen3:4b-instruct',
      stream: false,
      format: replySchema([end]),
      options: { num_predict: 700, num_ctx: 9000 },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    });
  });

  test('finds /api/chat from a url with a path or a trailing slash', async () => {
    const { master, calls } = setup(async () => json(body()), { url: 'http://host:1234/' });
    await master.takeTurn(request());
    expect(calls[0]?.url).toBe('http://host:1234/api/chat');
  });
});

describe('the answer', () => {
  test('is the narration and the calls, with the counts Ollama reports and the model it ran', async () => {
    const calls = [{ id: 'a', name: 'end', arguments: {} }];
    const content = JSON.stringify({ ...REPLY, toolCalls: calls });
    expect(await turnOf(json(body({ message: { role: 'assistant', content } })))).toStrictEqual({
      ok: true,
      turn: {
        narration: REPLY.narration,
        toolCalls: calls,
        usage: {
          inputTokens: 120,
          outputTokens: 45,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          model: 'ollama:qwen3:4b-instruct',
        },
      },
    });
  });

  test('counts zero tokens when Ollama reports none', async () => {
    const answer = await turnOf(json(body({ prompt_eval_count: undefined, eval_count: 'many' })));
    expect(answer).toStrictEqual({
      ok: true,
      turn: {
        ...REPLY,
        usage: {
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          model: 'ollama:qwen3:4b-instruct',
        },
      },
    });
  });
});

describe('the failures', () => {
  test('are unavailable on a status that is not ok, or when the request cannot be made', async () => {
    expect(await turnOf(json({ error: 'model not found' }, 404))).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    const refused = setup(async () => {
      throw new TypeError('fetch failed');
    });
    expect(await refused.master.takeTurn(request())).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });

  test.each([
    ['a body that is not JSON', new Response('no json')],
    ['a body that is not an object', json([])],
    ['no message', json({})],
    ['a message that is not an object', json({ message: 'hi' })],
    ['a message without content', json({ message: {} })],
    ['content that is not text', json({ message: { content: 5 } })],
    [
      'a list whose text would read as a reply',
      json({ message: { content: ['{"toolCalls":[]}'] } }),
    ],
    ['content that is not a reply', json({ message: { content: 'plain words' } })],
  ])('are an invalid reply for %s', async (_, response) => {
    expect(await turnOf(response)).toStrictEqual({ ok: false, error: 'invalid_reply' });
  });
});

describe('the timeout', () => {
  test('aborts the request after the time given and answers timeout', async () => {
    vi.useFakeTimers();
    try {
      const signals: AbortSignal[] = [];
      const hanging = createOllamaGameMaster(
        (_url, init) =>
          new Promise((_, reject) => {
            signals.push(init.signal);
            init.signal.addEventListener('abort', () => reject(new Error('aborted')));
          }),
        config({ timeoutMs: 1000 }),
      );
      const result = hanging.takeTurn(request());
      await vi.advanceTimersByTimeAsync(999);
      expect(signals[0]?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(signals[0]?.aborted).toBe(true);
      expect(await result).toStrictEqual({ ok: false, error: 'timeout' });
    } finally {
      vi.useRealTimers();
    }
  });

  test('does not leave the timer running once it has an answer', async () => {
    vi.useFakeTimers();
    try {
      const { master } = setup(async () => json(body()));
      await master.takeTurn(request());
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
