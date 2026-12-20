import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { GameMasterAI } from '../../../src/application/ai/GameMasterAI';

const composed: { gm: GameMasterAI | null } = vi.hoisted(() => ({ gm: null }));

vi.mock('../../../src/composition/composeGm', () => ({
  composeCombatReader: () => ({ read: async () => null }),
  composeFoundReader: () => async () => [],
  composeGm: (deps: { gm: GameMasterAI }) => {
    composed.gm = deps.gm;
    return async () => new Response('{}');
  },
}));

import { startBridge } from '../../../src/dev/bridge/bridge';

const REPLY = JSON.stringify({ narration: [{ kind: 'narration', text: 'Hola' }], toolCalls: [] });
const request = {
  role: 'gm' as const,
  context: [{ kind: 'scene' as const, content: 'S', cacheable: false }],
  tools: [{ name: 'roll', description: 'd', args: {} }],
};
const env = (model: string) =>
  [
    'SUPABASE_URL=http://127.0.0.1:54321',
    'SUPABASE_ANON_KEY=a',
    'SUPABASE_SERVICE_ROLE_KEY=s',
    `GM_BRIDGE_MODEL=${model}`,
    'GM_BRIDGE_PORT=0',
  ].join('\n');

describe('the bridge records the model calls', () => {
  let dir: string;
  const closers: (() => Promise<void>)[] = [];
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'bridge-rec-'));
  });
  afterEach(async () => {
    for (const close of closers.splice(0)) await close();
    rmSync(dir, { recursive: true, force: true });
  });

  async function start(
    model: string,
    run: () => Promise<never> | never,
    fetch: () => Promise<Response>,
  ) {
    let clock = 5_000;
    const bridge = await startBridge({
      envText: env(model),
      tokenFile: path.join(dir, 'token'),
      createClient: () => ({}),
      run: run as never,
      fetch: fetch as never,
      now: () => (clock += 100),
      randomBytes: (size) => new Uint8Array(size),
      log: () => {},
    });
    closers.push(bridge.close);
    return bridge;
  }

  test('with the stdout of Claude Code as the raw text', async () => {
    const stdout = JSON.stringify({ result: REPLY, usage: { input_tokens: 4 } });
    const bridge = await start(
      'claude-code',
      async () => ({ exitCode: 0, stdout, timedOut: false }) as never,
      async () => new Response(''),
    );
    await composed.gm?.takeTurn(request);
    expect(bridge.calls.list()).toHaveLength(1);
    expect(bridge.calls.list()[0]).toMatchObject({
      id: 1,
      model: 'claude-code',
      durationMs: 100,
      raw: stdout,
      request: { tools: ['roll'] },
      usage: { inputTokens: 4 },
    });
  });

  test('with the body of Ollama as the raw text, while the adapter still understands it', async () => {
    const body = JSON.stringify({ message: { content: REPLY }, eval_count: 9 });
    const bridge = await start(
      'ollama:m',
      async () => {
        throw new Error('no claude');
      },
      async () => new Response(body),
    );
    const answer = await composed.gm?.takeTurn(request);
    expect(answer).toMatchObject({ ok: true, turn: { usage: { outputTokens: 9 } } });
    expect(bridge.calls.list()[0]).toMatchObject({ model: 'ollama:m', raw: body });
  });

  test('and serves them to the dev page, behind the token and the origin, until they are cleared', async () => {
    const bridge = await start(
      'claude-code',
      async () => ({ exitCode: 0, stdout: 'x', timedOut: false }) as never,
      async () => new Response(''),
    );
    await composed.gm?.takeTurn(request);
    const url = `http://127.0.0.1:${bridge.port}/calls`;
    const headers = { 'X-Bridge-Token': bridge.token, Origin: 'http://localhost:5173' };
    expect((await fetch(url)).status).toBe(401);
    expect(
      (await fetch(url, { headers: { ...headers, Origin: 'https://evil.example' } })).status,
    ).toBe(403);
    const preflight = await fetch(url, { method: 'OPTIONS', headers: { Origin: headers.Origin } });
    expect(preflight.headers.get('Access-Control-Allow-Methods')).toBe(
      'GET, POST, DELETE, OPTIONS',
    );
    const listed = await fetch(url, { headers });
    expect(listed.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    expect(((await listed.json()) as { id: number }[]).map((call) => call.id)).toStrictEqual([1]);
    expect((await fetch(url, { method: 'DELETE', headers })).status).toBe(204);
    expect(await (await fetch(url, { headers })).json()).toStrictEqual([]);
    expect((await fetch(url, { method: 'PUT', headers })).status).toBe(405);
  });
});
