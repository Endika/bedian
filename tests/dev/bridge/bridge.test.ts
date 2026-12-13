import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  BRIDGE_CALL_TIMEOUT_MS,
  type BridgeDeps,
  createBridgeGameMaster,
  OLLAMA_URL,
  startBridge,
} from '../../../src/dev/bridge/bridge';
import type { ClaudeRun } from '../../../src/infrastructure/ai/claudeCodeGameMaster';
import type { OllamaFetch } from '../../../src/infrastructure/ai/ollamaGameMaster';

const REPLY = JSON.stringify({ narration: [{ kind: 'narration', text: 'Hola' }], toolCalls: [] });
const request = {
  context: [{ kind: 'scene' as const, content: 'S', cacheable: false }],
  tools: [],
};

describe('the game master of the bridge', () => {
  test('is Claude Code for claude-code', async () => {
    const stdins: string[] = [];
    const run: ClaudeRun = async (_args, stdin) => {
      stdins.push(stdin);
      return {
        exitCode: 0,
        stdout: JSON.stringify({ result: REPLY, usage: { input_tokens: 4 } }),
        timedOut: false,
      };
    };
    const fetch: OllamaFetch = async () => {
      throw new Error('Ollama must not be asked');
    };
    const answer = await createBridgeGameMaster('claude-code', { run, fetch }).takeTurn(request);
    expect(stdins).toHaveLength(1);
    expect(answer).toMatchObject({
      ok: true,
      turn: { usage: { inputTokens: 4, model: 'claude-code' } },
    });
  });

  test('is the Ollama model that follows the prefix, asked at the local address, with room to think', async () => {
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    const fetch: OllamaFetch = async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ message: { content: REPLY }, eval_count: 9 }));
    };
    const run: ClaudeRun = async () => {
      throw new Error('Claude Code must not be asked');
    };
    const answer = await createBridgeGameMaster('ollama:qwen3:4b-instruct', {
      run,
      fetch,
    }).takeTurn(request);
    expect(OLLAMA_URL).toBe('http://127.0.0.1:11434');
    expect(calls.map((call) => call.url)).toStrictEqual(['http://127.0.0.1:11434/api/chat']);
    expect(calls[0]?.body.model).toBe('qwen3:4b-instruct');
    expect(calls[0]?.body.options).toStrictEqual({ num_predict: 1024, num_ctx: 16_384 });
    expect(answer).toMatchObject({
      ok: true,
      turn: { usage: { outputTokens: 9, model: 'ollama:qwen3:4b-instruct' } },
    });
  });

  test('gives a local model two minutes for a call', () => {
    expect(BRIDGE_CALL_TIMEOUT_MS).toBe(120_000);
  });
});

const ENV = [
  'SUPABASE_URL=http://127.0.0.1:54321',
  'SUPABASE_ANON_KEY=anon-key',
  'SUPABASE_SERVICE_ROLE_KEY=service-key',
  'GM_BRIDGE_MODEL=claude-code',
  'GM_BRIDGE_PORT=0',
].join('\n');

const JWT = 'aaa.bbb.ccc';
const TURN = {
  campaignId: '11111111-1111-4111-8111-111111111111',
  boardId: '22222222-2222-4222-8222-222222222222',
};

describe('starting the bridge', () => {
  let dir: string;
  let tokenFile: string;
  const closers: (() => Promise<void>)[] = [];
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'bridge-'));
    tokenFile = path.join(dir, 'token');
  });
  afterEach(async () => {
    for (const close of closers.splice(0)) await close();
    rmSync(dir, { recursive: true, force: true });
  });

  async function start(over: Partial<BridgeDeps> = {}, authStatus: number | null = null) {
    const created: { url: string; key: string; options: Record<string, unknown> }[] = [];
    const logs: string[] = [];
    const bridge = await startBridge({
      envText: ENV,
      tokenFile,
      createClient: (url, key, options) => {
        created.push({ url, key, options: options as Record<string, unknown> });
        return {
          auth: {
            getUser: async () =>
              authStatus === null
                ? { data: { user: { id: 'user-1' } }, error: null }
                : { data: { user: null }, error: { status: authStatus } },
          },
        };
      },
      run: async () => {
        throw new Error('the model must not be asked');
      },
      fetch: async () => {
        throw new Error('the model must not be asked');
      },
      randomBytes: (size) => Uint8Array.from({ length: size }, (_, index) => index),
      log: (line) => logs.push(line),
      ...over,
    });
    closers.push(bridge.close);
    const call = (headers: Record<string, string>, body: unknown = TURN) =>
      fetch(`http://127.0.0.1:${bridge.port}/`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
    return { bridge, created, logs, call };
  }

  test('listens on the loopback interface at the port of the environment, and says which model', async () => {
    const { bridge } = await start();
    expect(bridge.port).toBeGreaterThan(0);
    expect(bridge.env).toStrictEqual({
      url: 'http://127.0.0.1:54321',
      anonKey: 'anon-key',
      serviceRoleKey: 'service-key',
      model: 'claude-code',
      port: 0,
    });
  });

  test('writes the token of this run, private, and returns it', async () => {
    const { bridge } = await start();
    expect(bridge.token).toBe(
      Buffer.from(Uint8Array.from({ length: 32 }, (_, i) => i)).toString('base64url'),
    );
    expect(readFileSync(tokenFile, 'utf-8')).toBe(bridge.token);
    expect(statSync(tokenFile).mode & 0o777).toBe(0o600);
  });

  test('builds the service role client without keeping a session, and asks Auth as the person', async () => {
    const { bridge, created, call } = await start();
    await call({ 'X-Bridge-Token': bridge.token, Authorization: `Bearer ${JWT}` }, {});
    expect(created).toStrictEqual([
      {
        url: 'http://127.0.0.1:54321',
        key: 'service-key',
        options: { auth: { persistSession: false, autoRefreshToken: false } },
      },
      {
        url: 'http://127.0.0.1:54321',
        key: 'anon-key',
        options: {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: `Bearer ${JWT}` } },
        },
      },
    ]);
  });

  test('does nothing without the token, even with a good session', async () => {
    const { call, created } = await start();
    const response = await call({ Authorization: `Bearer ${JWT}` });
    expect(response.status).toBe(401);
    expect(await response.json()).toStrictEqual({ error: 'unauthorized' });
    expect(created).toHaveLength(1);
  });

  test('still wants the person to be signed in: the JWT is checked by the handler', async () => {
    const { bridge, call } = await start({}, 401);
    const response = await call({ 'X-Bridge-Token': bridge.token, Authorization: `Bearer ${JWT}` });
    expect(response.status).toBe(401);
    expect(await response.json()).toStrictEqual({ error: 'unauthorized' });
  });

  test('plays the same handler as the function: a body that is no turn is refused as invalid', async () => {
    const { bridge, call } = await start();
    const response = await call(
      { 'X-Bridge-Token': bridge.token, Authorization: `Bearer ${JWT}` },
      { nope: true },
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toStrictEqual({ error: 'invalid_request' });
  });

  test('lets the dev page read the answers and no other page', async () => {
    const { bridge, call } = await start();
    const headers = { 'X-Bridge-Token': bridge.token, Authorization: `Bearer ${JWT}` };
    const page = await call({ ...headers, Origin: 'http://localhost:5173' }, {});
    expect(page.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    const other = await call({ ...headers, Origin: 'https://endika.github.io' }, {});
    expect(other.status).toBe(403);
  });

  test('refuses to start with an environment that is not complete, and writes no token', async () => {
    await expect(start({ envText: 'SUPABASE_URL=x' })).rejects.toThrow(
      new Error('missing SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY'),
    );
    expect(() => statSync(tokenFile)).toThrow();
  });
});
