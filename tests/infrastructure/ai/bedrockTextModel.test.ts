import { afterEach, describe, expect, test, vi } from 'vitest';
import type { BedrockConfig, BedrockFetch } from '../../../src/infrastructure/ai/bedrockConverse';
import { createBedrockTextModel } from '../../../src/infrastructure/ai/bedrockTextModel';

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

  test('joins the text blocks and skips the ones that are not text', async () => {
    const content = [{ text: 'a' }, { toolUse: { name: 'x' } }, { text: 'b' }];
    const { model } = answering(json(reply({ output: { message: { content } } })));
    expect(await model.complete(PROMPT)).toMatchObject({ ok: true, text: 'ab' });
  });

  test.each([
    ['a body that is not JSON', new Response('nope')],
    ['an output without message', json(reply({ output: {} }))],
    [
      'a content item that is not an object',
      json(reply({ output: { message: { content: ['x'] } } })),
    ],
    ['an answer cut off by the token limit', json(reply({ stopReason: 'max_tokens' }))],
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
});
