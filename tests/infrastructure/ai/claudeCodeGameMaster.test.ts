import { describe, expect, test } from 'vitest';
import type { GameMasterRequest } from '../../../src/application/ai/GameMasterAI';
import type { GmTool } from '../../../src/application/ai/toolSpec';
import {
  CLAUDE_CODE_MODEL,
  type ClaudeRun,
  type ClaudeRunResult,
  createClaudeCodeGameMaster,
} from '../../../src/infrastructure/ai/claudeCodeGameMaster';
import { buildPrompt, replySchema } from '../../../src/infrastructure/ai/jsonReply';

const end: GmTool = { name: 'end', description: 'End it', args: {} };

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

const output = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    type: 'result',
    is_error: false,
    result: JSON.stringify(REPLY),
    usage: {
      input_tokens: 2,
      output_tokens: 14,
      cache_read_input_tokens: 649,
      cache_creation_input_tokens: 2443,
    },
    ...over,
  });

const done = (stdout: string, over: Partial<ClaudeRunResult> = {}): ClaudeRunResult => ({
  exitCode: 0,
  stdout,
  timedOut: false,
  ...over,
});

function setup(answer: () => Promise<ClaudeRunResult>) {
  const calls: { args: readonly string[]; stdin: string }[] = [];
  const run: ClaudeRun = (args, stdin) => {
    calls.push({ args, stdin });
    return answer();
  };
  return { calls, master: createClaudeCodeGameMaster(run) };
}

const turnOf = (result: ClaudeRunResult) => setup(async () => result).master.takeTurn(request());

describe('the call', () => {
  test('runs one print-mode call with nothing it could use or keep, the reply schema and a fixed role', async () => {
    const { master, calls } = setup(async () => done(output()));
    await master.takeTurn(request());
    expect(calls).toHaveLength(1);
    expect(calls[0]?.args).toStrictEqual([
      '-p',
      '--output-format',
      'json',
      '--tools',
      '',
      '--strict-mcp-config',
      '--setting-sources',
      '',
      '--no-session-persistence',
      '--system-prompt',
      'You are the engine of a tabletop role-playing game master. You answer only with the JSON asked for.',
      '--json-schema',
      JSON.stringify(replySchema([end])),
    ]);
  });

  test('sends the whole prompt, the system part and then the rest, through standard input', async () => {
    const { master, calls } = setup(async () => done(output()));
    await master.takeTurn(request());
    const { system, user } = buildPrompt(request().context, [end]);
    expect(calls[0]?.stdin).toBe(`${system}\n\n${user}`);
  });
});

describe('the answer', () => {
  test('is the narration and the calls, with the usage the process reported', async () => {
    const calls = [{ id: 'a', name: 'end', arguments: {} }];
    expect(
      await turnOf(done(output({ result: JSON.stringify({ ...REPLY, toolCalls: calls }) }))),
    ).toStrictEqual({
      ok: true,
      turn: {
        narration: REPLY.narration,
        toolCalls: calls,
        usage: {
          inputTokens: 2,
          outputTokens: 14,
          cacheReadTokens: 649,
          cacheWriteTokens: 2443,
          model: 'claude-code',
        },
      },
    });
    expect(CLAUDE_CODE_MODEL).toBe('claude-code');
  });

  test('counts zero tokens when the process reported none', async () => {
    const zero = {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      model: 'claude-code',
    };
    for (const usage of [undefined, null, [], { input_tokens: 'many' }]) {
      const answer = await turnOf(done(output({ usage })));
      expect(answer).toStrictEqual({ ok: true, turn: { ...REPLY, usage: zero } });
    }
  });
});

describe('the failures', () => {
  test('are unavailable when the process cannot be run, or ends with a code other than 0', async () => {
    const failing = setup(async () => {
      throw new Error('spawn claude ENOENT');
    });
    expect(await failing.master.takeTurn(request())).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    for (const exitCode of [1, 2, null]) {
      expect(await turnOf(done(output(), { exitCode }))).toStrictEqual({
        ok: false,
        error: 'unavailable',
      });
    }
  });

  test('are a timeout when the timeout killed it, whatever its code says', async () => {
    for (const exitCode of [null, 0, 1]) {
      expect(await turnOf(done('', { exitCode, timedOut: true }))).toStrictEqual({
        ok: false,
        error: 'timeout',
      });
    }
  });

  test('are unavailable when Claude Code says the call was an error', async () => {
    expect(await turnOf(done(output({ is_error: true })))).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });

  test.each([
    ['output that is not JSON', 'no json'],
    ['output that is not an object', '[]'],
    ['null', 'null'],
    ['no result', JSON.stringify({ is_error: false })],
    ['a result that is not text', JSON.stringify({ result: { a: 1 } })],
    ['a list whose text would read as a reply', JSON.stringify({ result: ['{"toolCalls":[]}'] })],
    ['a result that is not a reply', JSON.stringify({ result: 'plain words' })],
    ['a result with a bad call', JSON.stringify({ result: '{"toolCalls":[1]}' })],
  ])('are an invalid reply for %s', async (_, stdout) => {
    expect(await turnOf(done(stdout))).toStrictEqual({ ok: false, error: 'invalid_reply' });
  });
});
