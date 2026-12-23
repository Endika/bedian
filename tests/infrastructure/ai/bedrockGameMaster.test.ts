import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { GameMasterRequest } from '../../../src/application/ai/GameMasterAI';
import { GM_TOOLS } from '../../../src/application/ai/gmTools';
import type { GmTool } from '../../../src/application/ai/toolSpec';
import type { BedrockConfig, BedrockFetch } from '../../../src/infrastructure/ai/bedrockConverse';
import { createBedrockGameMaster } from '../../../src/infrastructure/ai/bedrockGameMaster';
import { signHeaders } from '../../../src/server/aws/sigv4';

const ARN = 'arn:aws:bedrock:eu-west-1:123456789012:application-inference-profile/abc123';
const URL_ =
  'https://bedrock-runtime.eu-west-1.amazonaws.com/model/' +
  'arn%3Aaws%3Abedrock%3Aeu-west-1%3A123456789012%3Aapplication-inference-profile%2Fabc123/converse';
const NOW = new Date('2026-12-13T10:20:30.000Z');

const config = (over: Partial<BedrockConfig> = {}): BedrockConfig => ({
  region: 'eu-west-1',
  accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
  secretAccessKey: 'secret-key',
  modelId: ARN,
  model: 'eu.anthropic.claude-sonnet-4-6',
  maxOutputTokens: 1234,
  timeoutMs: 5000,
  ...over,
});

type Call = { url: string; init: Parameters<BedrockFetch>[1] };

const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), { status });

const reply = (over: Record<string, unknown> = {}) => ({
  output: { message: { role: 'assistant', content: [{ text: '[]' }] } },
  usage: { inputTokens: 10, outputTokens: 5 },
  ...over,
});

const setup = (answer: () => Promise<Response>, over: Partial<BedrockConfig> = {}) => {
  const calls: Call[] = [];
  const fetchUrl: BedrockFetch = (url, init) => {
    calls.push({ url, init });
    return answer();
  };
  return { calls, master: createBedrockGameMaster(config(over), fetchUrl, () => NOW) };
};

const answering = (response: Response | (() => Response)) =>
  setup(async () => (typeof response === 'function' ? response() : response));

const request = (over: Partial<GameMasterRequest> = {}): GameMasterRequest => ({
  role: 'gm',
  context: [{ kind: 'scene', content: 'scene', cacheable: false }],
  tools: [],
  ...over,
});

const turnOf = async (payload: unknown, role: 'gm' | 'companion' = 'gm') => {
  const { master } = answering(json(payload));
  return master.takeTurn(request({ role }));
};

afterEach(() => {
  vi.useRealTimers();
});

describe('the request', () => {
  test('goes to the Converse endpoint of the region with the model ARN encoded in the path', async () => {
    const { master, calls } = answering(json(reply()));
    await master.takeTurn(request());
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(URL_);
    expect(calls[0]?.init.method).toBe('POST');
  });

  test('puts the cacheable prefix in system with a cache point, and the rest in one user message', async () => {
    const { master, calls } = answering(json(reply()));
    await master.takeTurn(
      request({
        context: [
          { kind: 'rules', content: 'rules', cacheable: true },
          { kind: 'scene', content: 'scene', cacheable: true },
          { kind: 'turns', content: 'turns', cacheable: false },
          { kind: 'turns', content: 'more', cacheable: false },
        ],
      }),
    );
    expect(JSON.parse(calls[0]?.init.body as string)).toStrictEqual({
      system: [{ text: 'rules' }, { text: 'scene' }, { cachePoint: { type: 'default' } }],
      messages: [{ role: 'user', content: [{ text: 'turns' }, { text: 'more' }] }],
      toolConfig: { tools: [] },
      inferenceConfig: { maxTokens: 1234 },
    });
  });

  test('has no system and no cache point when nothing is cacheable', async () => {
    const { master, calls } = answering(json(reply()));
    await master.takeTurn(request());
    expect(JSON.parse(calls[0]?.init.body as string)).toStrictEqual({
      messages: [{ role: 'user', content: [{ text: 'scene' }] }],
      toolConfig: { tools: [] },
      inferenceConfig: { maxTokens: 1234 },
    });
  });

  test('describes every kind of argument as JSON Schema and lists the required ones', async () => {
    const tool: GmTool = {
      name: 'everything',
      description: 'All the kinds',
      args: {
        a: { type: 'id', description: 'an id', required: true },
        b: { type: 'text', maxLength: 50, description: 'a text', required: false },
        c: { type: 'integer', min: -2, max: 9, description: 'an int', required: true },
        d: { type: 'boolean', description: 'a flag', required: false },
        e: { type: 'enum', values: ['x', 'y'], description: 'a choice', required: true },
        f: { type: 'dice', description: 'dice', required: true },
        g: { type: 'scalar', description: 'any', required: false },
        h: { type: 'ids', maxItems: 7, description: 'ids', required: true },
      },
    };
    const { master, calls } = answering(json(reply()));
    await master.takeTurn(
      request({ tools: [tool, GM_TOOLS.find((t) => t.name === 'end_combat') as GmTool] }),
    );
    const id = { type: 'string', minLength: 1, maxLength: 64 };
    expect(JSON.parse(calls[0]?.init.body as string).toolConfig).toStrictEqual({
      tools: [
        {
          toolSpec: {
            name: 'everything',
            description: 'All the kinds',
            inputSchema: {
              json: {
                type: 'object',
                properties: {
                  a: { ...id, description: 'an id' },
                  b: { type: 'string', minLength: 1, maxLength: 50, description: 'a text' },
                  c: { type: 'integer', minimum: -2, maximum: 9, description: 'an int' },
                  d: { type: 'boolean', description: 'a flag' },
                  e: { type: 'string', enum: ['x', 'y'], description: 'a choice' },
                  f: { type: 'string', description: 'dice' },
                  g: {
                    anyOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }],
                    description: 'any',
                  },
                  h: { type: 'array', items: id, minItems: 1, maxItems: 7, description: 'ids' },
                },
                required: ['a', 'c', 'e', 'f', 'h'],
                additionalProperties: false,
              },
            },
          },
        },
        {
          toolSpec: {
            name: 'end_combat',
            description: 'End the combat that is running.',
            inputSchema: {
              json: { type: 'object', properties: {}, required: [], additionalProperties: false },
            },
          },
        },
      ],
    });
  });

  test('is signed for the bedrock service with the headers and the body that are sent', async () => {
    const { master, calls } = answering(json(reply()));
    await master.takeTurn(request());
    const { body, headers } = (calls[0] as Call).init;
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
    expect(headers.authorization).toContain('/20261213/eu-west-1/bedrock/aws4_request');
    expect(headers).not.toHaveProperty('x-amz-security-token');
  });

  test('signs with the session token when there is one', async () => {
    const calls: Call[] = [];
    const withToken = createBedrockGameMaster(
      config({ sessionToken: 'tok' }),
      (url, init) => {
        calls.push({ url, init });
        return Promise.resolve(json(reply()));
      },
      () => NOW,
    );
    await withToken.takeTurn(request());
    expect(calls[0]?.init.headers['x-amz-security-token']).toBe('tok');
    expect(calls[0]?.init.headers.authorization).toContain('x-amz-security-token');
  });

  test('reads the clock once per turn', async () => {
    const times = [new Date('2026-01-01T00:00:00Z'), new Date('2026-02-02T00:00:00Z')];
    const stamps: string[] = [];
    const master = createBedrockGameMaster(
      config(),
      (_url, init) => {
        stamps.push(init.headers['x-amz-date'] as string);
        return Promise.resolve(json(reply()));
      },
      () => times.shift() as Date,
    );
    await master.takeTurn(request());
    await master.takeTurn(request());
    expect(stamps).toStrictEqual(['20260101T000000Z', '20260202T000000Z']);
  });
});

describe('the answer', () => {
  test('parses the text as the narration and carries the usage with the model', async () => {
    const narration = [{ kind: 'narration', text: 'Hola' }];
    expect(
      await turnOf(
        reply({
          output: { message: { content: [{ text: JSON.stringify(narration) }] } },
          usage: {
            inputTokens: 100,
            outputTokens: 20,
            cacheReadInputTokens: 60,
            cacheWriteInputTokens: 30,
          },
        }),
      ),
    ).toStrictEqual({
      ok: true,
      turn: {
        narration,
        read: 'json',
        toolCalls: [],
        usage: {
          inputTokens: 100,
          outputTokens: 20,
          cacheReadTokens: 60,
          cacheWriteTokens: 30,
          model: 'eu.anthropic.claude-sonnet-4-6',
        },
      },
    });
  });

  test('counts a cache that is not reported as zero', async () => {
    const result = await turnOf(reply({ usage: { inputTokens: 1, outputTokens: 2 } }));
    expect(result).toMatchObject({
      ok: true,
      turn: { usage: { cacheReadTokens: 0, cacheWriteTokens: 0 } },
    });
    const odd = await turnOf(
      reply({
        usage: {
          inputTokens: 1,
          outputTokens: 2,
          cacheReadInputTokens: 'x',
          cacheWriteInputTokens: null,
        },
      }),
    );
    expect(odd).toMatchObject({ turn: { usage: { cacheReadTokens: 0, cacheWriteTokens: 0 } } });
  });

  test('joins the text blocks before parsing them', async () => {
    const result = await turnOf(
      reply({
        output: { message: { content: [{ text: '[{"kind":' }, { text: '"narration"}]' }] } },
      }),
    );
    expect(result).toMatchObject({ turn: { narration: [{ kind: 'narration' }] } });
  });

  test('joins the text blocks with a new line, so words are not run together', async () => {
    const result = await turnOf(
      reply({ output: { message: { content: [{ text: 'Me acerco.' }, { text: 'Y miro.' }] } } }),
      'companion',
    );
    expect(result).toMatchObject({ turn: { narration: [{ text: 'Me acerco.\nY miro.' }] } });
  });

  test('keeps the lists a companion sends in separate text items, in order', async () => {
    const one = { kind: 'narration', text: 'Uno.' };
    const two = { kind: 'narration', text: 'Dos.' };
    const result = await turnOf(
      reply({
        output: {
          message: { content: [{ text: JSON.stringify([one]) }, { text: JSON.stringify([two]) }] },
        },
      }),
      'companion',
    );
    expect(result).toMatchObject({ turn: { narration: [one, two], read: 'slice' } });
  });

  test('keeps the text of the game master that is not a list as it is, for validation to refuse', async () => {
    const result = await turnOf(
      reply({ output: { message: { content: [{ text: 'Érase una vez' }] } } }),
    );
    expect(result).toMatchObject({
      ok: true,
      turn: { narration: 'Érase una vez', read: 'refused:not_json' },
    });
  });

  test('reads the words of a companion before a tool call as its narration', async () => {
    const result = await turnOf(
      reply({
        output: {
          message: {
            content: [
              { text: 'Me acerco a Bruna.' },
              { toolUse: { toolUseId: 't1', name: 'heal', input: {} } },
            ],
          },
        },
      }),
      'companion',
    );
    expect(result).toMatchObject({
      turn: {
        narration: [{ kind: 'narration', text: 'Me acerco a Bruna.' }],
        read: 'prose',
        toolCalls: [{ id: 't1' }],
      },
    });
  });

  test('reads the role of the request, which the game master and a companion are not alike in', async () => {
    const payload = reply({
      output: { message: { content: [{ text: 'Voy a la puerta.' }] } },
    });
    const as = async (role: 'gm' | 'companion') =>
      (await answering(json(payload)).master.takeTurn(request({ role }))) as {
        turn: { read: string };
      };
    expect((await as('gm')).turn.read).toBe('refused:not_json');
    expect((await as('companion')).turn.read).toBe('prose');
  });

  test('has an empty narration when the model sent no text', async () => {
    const result = await turnOf(
      reply({
        output: {
          message: {
            content: [{ toolUse: { toolUseId: 't1', name: 'heal', input: { amount: 3 } } }],
          },
        },
      }),
    );
    expect(result).toStrictEqual({
      ok: true,
      turn: {
        narration: [],
        read: 'empty',
        toolCalls: [{ id: 't1', name: 'heal', arguments: { amount: 3 } }],
        usage: expect.any(Object),
      },
    });
    expect(await turnOf(reply({ output: { message: { content: [] } } }))).toMatchObject({
      turn: { narration: [], toolCalls: [] },
    });
  });

  test('turns every toolUse into a raw call, in order, next to the text', async () => {
    const result = await turnOf(
      reply({
        output: {
          message: {
            content: [
              { toolUse: { toolUseId: 'a', name: 'move_token', input: { x: 1 } } },
              { text: '[]' },
              { toolUse: { toolUseId: 'b', name: 'end_combat' } },
            ],
          },
        },
      }),
    );
    expect(result).toMatchObject({
      turn: {
        narration: [],
        toolCalls: [
          { id: 'a', name: 'move_token', arguments: { x: 1 } },
          { id: 'b', name: 'end_combat', arguments: undefined },
        ],
      },
    });
  });

  test('ignores blocks that are neither text nor a tool call', async () => {
    const result = await turnOf(
      reply({
        output: { message: { content: [{ reasoningContent: {} }, { text: 5 }, { text: '[]' }] } },
      }),
    );
    expect(result).toMatchObject({ ok: true, turn: { narration: [], toolCalls: [] } });
  });
});

describe('an answer that is not the expected shape', () => {
  const INVALID = { ok: false, error: 'invalid_reply' };
  const withContent = (content: unknown) => reply({ output: { message: { content } } });
  const call = (toolUse: unknown) => withContent([{ toolUse }]);

  test.each([
    ['null', null],
    ['an array', []],
    ['a number', 7],
    ['no output', { usage: { inputTokens: 1, outputTokens: 1 } }],
    ['an output that is not an object', reply({ output: 'x' })],
    ['an output without message', reply({ output: {} })],
    ['a message that is not an object', reply({ output: { message: 'x' } })],
    ['a message without content', reply({ output: { message: {} } })],
    ['content that is not a list', withContent({ text: '[]' })],
    ['a content item that is not an object', withContent(['x'])],
    ['no usage', { output: reply().output }],
    ['usage that is not an object', reply({ usage: 3 })],
    ['input tokens that are not a number', reply({ usage: { inputTokens: '1', outputTokens: 1 } })],
    ['no input tokens', reply({ usage: { outputTokens: 1 } })],
    [
      'output tokens that are not a number',
      reply({ usage: { inputTokens: 1, outputTokens: '1' } }),
    ],
    ['no output tokens', reply({ usage: { inputTokens: 1 } })],
    ['a toolUse that is not an object', call('x')],
    ['a toolUse that is null', call(null)],
    ['a toolUse that is a list', call([])],
    ['a toolUse without id', call({ name: 'heal', input: {} })],
    ['a toolUse with a numeric id', call({ toolUseId: 1, name: 'heal', input: {} })],
    ['a toolUse without name', call({ toolUseId: 't', input: {} })],
    ['a toolUse with a numeric name', call({ toolUseId: 't', name: 1, input: {} })],
  ])('is invalid_reply when there is %s', async (_, payload) => {
    expect(await turnOf(payload)).toStrictEqual(INVALID);
  });

  test('is invalid_reply when the body is not JSON', async () => {
    const { master } = answering(new Response('<html>oops</html>', { status: 200 }));
    expect(await master.takeTurn(request())).toStrictEqual(INVALID);
  });
});

describe('failures', () => {
  test.each([
    [429, 'ThrottlingException'],
    [429, 'ServiceQuotaExceededException'],
    [403, 'AccessDeniedException'],
    [404, 'ResourceNotFoundException'],
    [400, 'ValidationException'],
    [500, 'InternalServerException'],
    [503, 'ServiceUnavailableException'],
  ])('answers unavailable to a %i %s without repeating what was said', async (status, name) => {
    const { master } = answering(() =>
      json({ message: 'secret-key AKIAIOSFODNN7EXAMPLE prompt text', __type: name }, status),
    );
    const result = await master.takeTurn(request());
    expect(result).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(JSON.stringify(result)).not.toContain('secret');
  });

  test('answers unavailable when the network fails', async () => {
    const { master } = setup(() => Promise.reject(new TypeError('fetch failed')));
    expect(await master.takeTurn(request())).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test('answers unavailable when the body cannot be read', async () => {
    const broken = new Response('x');
    vi.spyOn(broken, 'text').mockRejectedValue(new Error('reset'));
    const { master } = answering(broken);
    expect(await master.takeTurn(request())).toStrictEqual({ ok: false, error: 'unavailable' });
  });
});

describe('the time limit', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  // Signing goes through crypto.subtle, which settles outside the fake clock.
  const untilSent = async (sent: () => unknown) => {
    while (!sent()) await new Promise((resolve) => setImmediate(resolve));
  };

  const neverAnswering = (timeoutMs: number) => {
    const seen: { signal?: AbortSignal } = {};
    const master = createBedrockGameMaster(
      config({ timeoutMs }),
      (_url, init) => {
        seen.signal = init.signal;
        return new Promise<Response>((_, reject) => {
          init.signal.addEventListener('abort', () => reject(new Error('aborted')));
        });
      },
      () => NOW,
    );
    return { master, seen };
  };

  test('answers timeout when nothing comes back in timeoutMs, and not a millisecond sooner', async () => {
    const { master, seen } = neverAnswering(5000);
    const turn = master.takeTurn(request());
    await untilSent(() => seen.signal);
    vi.advanceTimersByTime(4999);
    expect(seen.signal?.aborted).toBe(false);
    vi.advanceTimersByTime(1);
    expect(seen.signal?.aborted).toBe(true);
    expect(await turn).toStrictEqual({ ok: false, error: 'timeout' });
  });

  test('also counts the time spent reading the body', async () => {
    const seen: { signal?: AbortSignal } = {};
    const master = createBedrockGameMaster(
      config({ timeoutMs: 100 }),
      (_url, init) => {
        seen.signal = init.signal;
        const response = new Response('x');
        vi.spyOn(response, 'text').mockImplementation(
          () =>
            new Promise((_, reject) => {
              init.signal.addEventListener('abort', () => reject(new Error('aborted')));
            }),
        );
        return Promise.resolve(response);
      },
      () => NOW,
    );
    const turn = master.takeTurn(request());
    await untilSent(() => seen.signal);
    vi.advanceTimersByTime(100);
    expect(await turn).toStrictEqual({ ok: false, error: 'timeout' });
  });

  test('stops the clock once it has an answer or a failure', async () => {
    const { master } = answering(() => json(reply()));
    await master.takeTurn(request());
    expect(vi.getTimerCount()).toBe(0);
    const failing = setup(() => Promise.reject(new TypeError('fetch failed')));
    expect(await failing.master.takeTurn(request())).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    expect(vi.getTimerCount()).toBe(0);
  });
});
