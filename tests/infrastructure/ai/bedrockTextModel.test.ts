import { afterEach, describe, expect, test, vi } from 'vitest';
import type { BedrockConfig, BedrockFetch } from '../../../src/infrastructure/ai/bedrockConverse';
import { createBedrockTextModel } from '../../../src/infrastructure/ai/bedrockTextModel';
import { signHeaders } from '../../../src/server/aws/sigv4';

const ARN = 'arn:aws:bedrock:eu-west-1:123456789012:application-inference-profile/abc123';
const URL_ = `https://bedrock-runtime.eu-west-1.amazonaws.com/model/${encodeURIComponent(ARN)}/converse`;
const NOW = new Date('2026-12-13T10:20:30.000Z');

const config = (over: Partial<BedrockConfig> = {}): BedrockConfig => ({
  region: 'eu-west-1',
  accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
  secretAccessKey: 'secret-key',
  modelId: ARN,
  model: 'eu.anthropic.claude-sonnet-4-6',
  maxOutputTokens: 4096,
  timeoutMs: 5000,
  ...over,
});

const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), { status });

const reply = (over: Record<string, unknown> = {}) => ({
  output: { message: { role: 'assistant', content: [{ text: '{"title":"x"}' }] } },
  usage: { inputTokens: 10, outputTokens: 5 },
  ...over,
});

const PROMPT = { system: 'SYSTEM', user: 'USER' };

function setup(answer: () => Promise<Response>, over: Partial<BedrockConfig> = {}) {
  const calls: { url: string; init: Parameters<BedrockFetch>[1] }[] = [];
  const model = createBedrockTextModel(
    config(over),
    (url, init) => {
      calls.push({ url, init });
      return answer();
    },
    () => NOW,
  );
  return { calls, model };
}

const answering = (response: Response) => setup(async () => response);

afterEach(() => {
  vi.useRealTimers();
});

describe('the request', () => {
  test('sends the system and the user parts, with no tools and the output limit', async () => {
    const { model, calls } = answering(json(reply()));
    await model.complete(PROMPT);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(URL_);
    expect(calls[0]?.init.method).toBe('POST');
    expect(JSON.parse(calls[0]?.init.body as string)).toStrictEqual({
      system: [{ text: 'SYSTEM' }],
      messages: [{ role: 'user', content: [{ text: 'USER' }] }],
      inferenceConfig: { maxTokens: 4096 },
    });
  });

  test('is signed for the bedrock service with the body that is sent', async () => {
    const { model, calls } = answering(json(reply()));
    await model.complete(PROMPT);
    const { body, headers } = (calls[0] as (typeof calls)[number]).init;
    expect(headers).toStrictEqual(
      await signHeaders({
        method: 'POST',
        url: URL_,
        headers: { 'content-type': 'application/json' },
        body,
        region: 'eu-west-1',
        service: 'bedrock',
        at: NOW,
        credentials: { accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'secret-key' },
      }),
    );
  });
});

describe('the answer', () => {
  test('is the text, with the usage and the name the ledger prices it by', async () => {
    const { model } = answering(
      json(
        reply({
          usage: {
            inputTokens: 100,
            outputTokens: 50,
            cacheReadInputTokens: 7,
            cacheWriteInputTokens: 3,
          },
        }),
      ),
    );
    expect(await model.complete(PROMPT)).toStrictEqual({
      ok: true,
      text: '{"title":"x"}',
      usage: {
        inputTokens: 100,
        outputTokens: 50,
        cacheReadTokens: 7,
        cacheWriteTokens: 3,
        model: 'eu.anthropic.claude-sonnet-4-6',
      },
    });
  });

  test('counts a cache that is not reported as zero', async () => {
    const { model } = answering(json(reply()));
    expect(await model.complete(PROMPT)).toMatchObject({
      usage: { cacheReadTokens: 0, cacheWriteTokens: 0 },
    });
  });

  test('joins the text blocks and skips the ones that are not text', async () => {
    const content = [{ text: 'a' }, { toolUse: { name: 'x' } }, { text: 'b' }];
    const { model } = answering(json(reply({ output: { message: { content } } })));
    expect(await model.complete(PROMPT)).toMatchObject({ ok: true, text: 'ab' });
  });

  test('is kept when the model ended its turn', async () => {
    const { model } = answering(json(reply({ stopReason: 'end_turn' })));
    expect(await model.complete(PROMPT)).toMatchObject({ ok: true, text: '{"title":"x"}' });
  });

  test('is empty when the model sent no text', async () => {
    const { model } = answering(json(reply({ output: { message: { content: [] } } })));
    expect(await model.complete(PROMPT)).toMatchObject({ ok: true, text: '' });
  });

  test.each([
    ['a body that is not JSON', new Response('nope')],
    ['a body that is not an object', json([])],
    ['no output', json(reply({ output: undefined }))],
    ['an output without message', json(reply({ output: {} }))],
    ['a message without content', json(reply({ output: { message: {} } }))],
    ['content that is not a list', json(reply({ output: { message: { content: 'x' } } }))],
    [
      'a content item that is not an object',
      json(reply({ output: { message: { content: ['x'] } } })),
    ],
    ['an answer cut off by the token limit', json(reply({ stopReason: 'max_tokens' }))],
    ['no usage', json(reply({ usage: undefined }))],
    ['usage that is not an object', json(reply({ usage: 3 }))],
    [
      'input tokens that are not a number',
      json(reply({ usage: { inputTokens: '1', outputTokens: 1 } })),
    ],
    [
      'output tokens that are not a number',
      json(reply({ usage: { inputTokens: 1, outputTokens: '1' } })),
    ],
  ])('is invalid_reply for %s', async (_name, response) => {
    const { model } = answering(response);
    expect(await model.complete(PROMPT)).toStrictEqual({ ok: false, error: 'invalid_reply' });
  });
});

describe('the failures', () => {
  test('are unavailable when the service refuses', async () => {
    const { model } = answering(json({}, 500));
    expect(await model.complete(PROMPT)).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test('are unavailable when the network fails', async () => {
    const { model } = setup(async () => {
      throw new TypeError('offline');
    });
    expect(await model.complete(PROMPT)).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test('are a timeout when nothing comes back in timeoutMs', async () => {
    vi.useFakeTimers();
    const seen: { signal?: AbortSignal } = {};
    const model = createBedrockTextModel(
      config({ timeoutMs: 100 }),
      (_url, init) =>
        new Promise((_, reject) => {
          seen.signal = init.signal;
          init.signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
      () => NOW,
    );
    const answer = model.complete(PROMPT);
    await vi.waitFor(() => expect(seen.signal).toBeDefined());
    vi.advanceTimersByTime(100);
    expect(await answer).toStrictEqual({ ok: false, error: 'timeout' });
  });
});
