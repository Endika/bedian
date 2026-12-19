import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { mapFromJson } from '../../../src/application/board/generated/mapJson';
import { packMap } from '../../../src/application/board/mapCodec';
import {
  BRIDGE_CALL_TIMEOUT_MS,
  BRIDGE_LEASE_SECONDS,
  type BridgeDeps,
  createBridgeGameMaster,
  createBridgeTextModel,
  OLLAMA_URL,
  startBridge,
} from '../../../src/dev/bridge/bridge';
import type { ClaudeRun } from '../../../src/infrastructure/ai/claudeCodeGameMaster';
import type { OllamaFetch } from '../../../src/infrastructure/ai/ollamaChat';
import { asText, draft } from '../../application/ai/dossierFixtures';
import { RAW_CLERIC } from '../../application/campaign/companion/companionFixtures';
import { openMap } from '../../domain/board/moveFixtures';
import { RAW_PLAN } from '../../domain/board/plan/planFixtures';

const REPLY = JSON.stringify({ narration: [{ kind: 'narration', text: 'Hola' }], toolCalls: [] });
const request = {
  role: 'gm' as const,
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

describe('the text model of the bridge', () => {
  const PROMPT = { system: 'S', user: 'U' };
  const noFetch: OllamaFetch = async () => {
    throw new Error('Ollama must not be asked');
  };
  const noRun: ClaudeRun = async () => {
    throw new Error('Claude Code must not be asked');
  };

  test('is Claude Code for claude-code', async () => {
    const stdins: string[] = [];
    const run: ClaudeRun = async (_args, stdin) => {
      stdins.push(stdin);
      return {
        exitCode: 0,
        stdout: JSON.stringify({ result: 'texto', usage: { input_tokens: 4 } }),
        timedOut: false,
      };
    };
    const answer = await createBridgeTextModel('claude-code', { run, fetch: noFetch }).complete(
      PROMPT,
    );
    expect(stdins).toStrictEqual(['S\n\nU']);
    expect(answer).toMatchObject({
      ok: true,
      text: 'texto',
      usage: { inputTokens: 4, model: 'claude-code' },
    });
  });

  test('is the Ollama model that follows the prefix, with room for a whole dossier', async () => {
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    const fetch: OllamaFetch = async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ message: { content: 'texto' }, eval_count: 9 }));
    };
    const answer = await createBridgeTextModel('ollama:qwen3:4b-instruct', {
      run: noRun,
      fetch,
    }).complete(PROMPT);
    expect(calls.map((call) => call.url)).toStrictEqual(['http://127.0.0.1:11434/api/chat']);
    expect(calls[0]?.body.model).toBe('qwen3:4b-instruct');
    expect(calls[0]?.body.options).toStrictEqual({ num_predict: 3000, num_ctx: 16_384 });
    expect(answer).toMatchObject({
      ok: true,
      text: 'texto',
      usage: { outputTokens: 9, model: 'ollama:qwen3:4b-instruct' },
    });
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
      now: () => 1_000,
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

  test('plays a whole turn with the model of the environment, which costs nothing and is known to the prices', async () => {
    const done = <T>(data: T) => Promise.resolve({ data, error: null });
    // Answers both the board store (one row) and the scene (lists) of an empty board.
    const query = (one: unknown, many: unknown[] = []) => {
      const chain: Record<string, unknown> = {
        select: () => chain,
        eq: () => chain,
        in: () => chain,
        order: () => chain,
        limit: () => chain,
        maybeSingle: () => done(one),
        // biome-ignore lint/suspicious/noThenProperty: the fake stands for an awaitable query builder.
        then: (resolve: (value: unknown) => unknown) => resolve({ data: many, error: null }),
      };
      return chain;
    };
    const map = JSON.parse(JSON.stringify(packMap(openMap(8, 5))));
    const admin = {
      from(table: string) {
        if (table === 'campaign_members') return query({ role: 'gm' }, [{ user_id: 'user-1' }]);
        if (table === 'boards') {
          return query({
            id: TURN.boardId,
            campaign_id: TURN.campaignId,
            version: 1,
            schema_version: 3,
            background_asset_id: null,
            map_snapshot: map,
            board_secrets: { data: map },
            campaigns: {
              profile_id: 'srd-5.2',
              title: 'Prueba',
              play_mode: 'normal',
              gm_mode: 'ia',
              lines: [],
              veils: [],
              romance: false,
              distance_unit: 'm',
              reply_length: 'breve',
              bar_colors: ['#c93c3c', '#3f9d57', '#3b78d4'],
              game_sessions: [],
            },
          });
        }
        return query(null);
      },
    };
    const { bridge, call, logs } = await start({
      createClient: (_url, key) =>
        key === 'service-key'
          ? admin
          : { auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) } },
      run: async () => ({
        exitCode: 0,
        stdout: JSON.stringify({ result: REPLY, usage: { input_tokens: 4 } }),
        timedOut: false,
      }),
    });
    const response = await call({ 'X-Bridge-Token': bridge.token, Authorization: `Bearer ${JWT}` });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      stop: 'done',
      blocks: [{ kind: 'narration', text: 'Hola' }],
    });
    expect(logs).toStrictEqual([]);
  });

  test('goes a step of the round on with a lease of five minutes and a model that is wired', async () => {
    const rpcs: [string, unknown][] = [];
    const none = Promise.resolve({ data: null, error: null });
    const claim = {
      step: 'gm',
      round: 1,
      lease_id: '33333333-3333-4333-8333-333333333333',
      attempt: 1,
      owner_id: '44444444-4444-4444-8444-444444444444',
      gm_mode: 'ia',
      answering_upto: 3,
    };
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: () => Promise.resolve({ data: { role: 'player' }, error: null }),
    };
    const admin = {
      from: (table: string) =>
        table === 'campaign_members'
          ? chain
          : { select: () => ({ eq: () => ({ maybeSingle: () => none }) }) },
      rpc: (fn: string, args: unknown) => {
        rpcs.push([fn, args]);
        return Promise.resolve({ data: fn === 'claim_turn_step' ? claim : null, error: null });
      },
    };
    const { bridge, call } = await start({
      createClient: (_url, key) =>
        key === 'service-key'
          ? admin
          : { auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) } },
    });
    const response = await call(
      { 'X-Bridge-Token': bridge.token, Authorization: `Bearer ${JWT}` },
      { action: 'advance', campaignId: TURN.campaignId },
    );
    expect(await response.json()).toStrictEqual({ ran: 'gm', next: 'idle' });
    expect(BRIDGE_LEASE_SECONDS).toBe(300);
    expect(rpcs[0]).toStrictEqual([
      'claim_turn_step',
      { p_campaign: TURN.campaignId, p_lease_seconds: 300 },
    ]);
    // The step got as far as looking for a board: a bridge with no model would have failed it before.
    expect(rpcs[1]).toStrictEqual([
      'fail_turn_step',
      {
        p_campaign: TURN.campaignId,
        p_lease: claim.lease_id,
        p_error: 'no_board',
        p_retryable: false,
      },
    ]);
  });

  test('drafts a dossier with the model of the environment, for free and under the same rules', async () => {
    const admin = {
      from: () => {
        const chain: Record<string, unknown> = {
          select: () => chain,
          eq: () => chain,
          maybeSingle: async () => ({
            data: {
              role: 'gm',
              profile_id: 'srd-5.2',
              play_mode: 'normal',
              gm_mode: 'ia',
              lines: ['arañas'],
              veils: [],
              romance: false,
              distance_unit: 'm',
              reply_length: 'breve',
              bar_colors: ['#c93c3c', '#3f9d57', '#3b78d4'],
            },
            error: null,
          }),
        };
        return chain;
      },
    };
    const stdins: string[] = [];
    const { bridge, call, logs } = await start({
      createClient: (_url, key) =>
        key === 'service-key'
          ? admin
          : { auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) } },
      run: async (_args, stdin) => {
        stdins.push(stdin);
        return {
          exitCode: 0,
          stdout: JSON.stringify({ result: asText(draft()), usage: { input_tokens: 4 } }),
          timedOut: false,
        };
      },
    });
    const response = await call(
      { 'X-Bridge-Token': bridge.token, Authorization: `Bearer ${JWT}` },
      {
        action: 'draft-dossier',
        campaignId: TURN.campaignId,
        request: 'Un pantano.',
        players: { count: 1, levels: [1] },
      },
    );
    expect(response.status).toBe(200);
    expect((await response.json()).dossier.title).toBe('La mina perdida');
    expect(stdins).toHaveLength(1);
    expect(stdins[0]).toContain('"Un pantano."');
    expect(stdins[0]).toContain('- "arañas"');
    expect(stdins[0]).toContain('CR 2: ');
    expect(logs).toStrictEqual([]);
  });

  test('drafts a companion with the model of the environment, built by the rules of the profile', async () => {
    const admin = {
      from: () => {
        const chain: Record<string, unknown> = {
          select: () => chain,
          eq: () => chain,
          maybeSingle: async () => ({
            data: {
              role: 'gm',
              profile_id: 'srd-5.2',
              play_mode: 'normal',
              gm_mode: 'ia',
              lines: ['arañas'],
              veils: [],
              romance: false,
              distance_unit: 'm',
              reply_length: 'breve',
              bar_colors: ['#c93c3c', '#3f9d57', '#3b78d4'],
            },
            error: null,
          }),
        };
        return chain;
      },
    };
    const stdins: string[] = [];
    const { bridge, call, logs } = await start({
      createClient: (_url, key) =>
        key === 'service-key'
          ? admin
          : { auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) } },
      run: async (_args, stdin) => {
        stdins.push(stdin);
        return {
          exitCode: 0,
          stdout: JSON.stringify({
            result: JSON.stringify(RAW_CLERIC),
            usage: { input_tokens: 4 },
          }),
          timedOut: false,
        };
      },
    });
    const response = await call(
      { 'X-Bridge-Token': bridge.token, Authorization: `Bearer ${JWT}` },
      {
        action: 'draft-companion',
        campaignId: TURN.campaignId,
        concept: 'Una clériga gruñona.',
        level: 3,
      },
    );
    expect(response.status).toBe(200);
    const { companion } = await response.json();
    expect(companion.character.data.name).toBe('Brunilda');
    expect(companion.character.data.classes[0].level).toBe(3);
    expect(stdins).toHaveLength(1);
    expect(stdins[0]).toContain('"Una clériga gruñona."');
    expect(stdins[0]).toContain('- "arañas"');
    expect(logs).toStrictEqual([]);
  });

  test('draws a map with the model of the environment, from the plan it describes', async () => {
    const admin = {
      from: () => {
        const chain: Record<string, unknown> = {
          select: () => chain,
          eq: () => chain,
          maybeSingle: async () => ({
            data: {
              role: 'gm',
              profile_id: 'srd-5.2',
              play_mode: 'normal',
              gm_mode: 'ia',
              lines: ['arañas'],
              veils: [],
              romance: false,
              distance_unit: 'm',
              reply_length: 'breve',
              bar_colors: ['#c93c3c', '#3f9d57', '#3b78d4'],
            },
            error: null,
          }),
        };
        return chain;
      },
    };
    const stdins: string[] = [];
    const { bridge, call, logs } = await start({
      createClient: (_url, key) =>
        key === 'service-key'
          ? admin
          : { auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) } },
      run: async (_args, stdin) => {
        stdins.push(stdin);
        return {
          exitCode: 0,
          stdout: JSON.stringify({ result: JSON.stringify(RAW_PLAN), usage: { input_tokens: 4 } }),
          timedOut: false,
        };
      },
    });
    const response = await call(
      { 'X-Bridge-Token': bridge.token, Authorization: `Bearer ${JWT}` },
      { action: 'draft-map', campaignId: TURN.campaignId, request: 'Una cripta.' },
    );
    expect(response.status).toBe(200);
    expect(mapFromJson((await response.json()).map)?.name).toBe('Cripta del pantano');
    expect(stdins).toHaveLength(1);
    expect(stdins[0]).toContain('"Una cripta."');
    expect(stdins[0]).toContain('- "arañas"');
    expect(logs).toStrictEqual([]);
  });

  test('refuses to start with an environment that is not complete, and writes no token', async () => {
    await expect(start({ envText: 'SUPABASE_URL=x' })).rejects.toThrow(
      new Error('missing SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, GM_BRIDGE_MODEL'),
    );
    expect(() => statSync(tokenFile)).toThrow();
  });
});
