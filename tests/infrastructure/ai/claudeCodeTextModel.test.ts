import { describe, expect, test } from 'vitest';
import {
  type ClaudeRun,
  type ClaudeRunResult,
  claudeArgs,
} from '../../../src/infrastructure/ai/claudeCodeGameMaster';
import { createClaudeCodeTextModel } from '../../../src/infrastructure/ai/claudeCodeTextModel';

const PROMPT = { system: 'SYSTEM', user: 'USER' };

const output = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    type: 'result',
    is_error: false,
    result: '{"title":"x"}',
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
  return { calls, model: createClaudeCodeTextModel(run) };
}

const answerOf = (result: ClaudeRunResult) => setup(async () => result).model.complete(PROMPT);

describe('the call', () => {
  test('runs one print-mode call with nothing it could use or keep, and no reply schema', async () => {
    const { model, calls } = setup(async () => done(output()));
    await model.complete(PROMPT);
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
    ]);
    expect(claudeArgs({ type: 'object' }).slice(-2)).toStrictEqual([
      '--json-schema',
      '{"type":"object"}',
    ]);
  });

  test('sends the system and the user parts through standard input', async () => {
    const { model, calls } = setup(async () => done(output()));
    await model.complete(PROMPT);
    expect(calls[0]?.stdin).toBe('SYSTEM\n\nUSER');
  });
});

describe('the answer', () => {
  test('is the text the process wrote, with the usage it reported', async () => {
    expect(await answerOf(done(output()))).toStrictEqual({
      ok: true,
      text: '{"title":"x"}',
      usage: {
        inputTokens: 2,
        outputTokens: 14,
        cacheReadTokens: 649,
        cacheWriteTokens: 2443,
        model: 'claude-code',
      },
    });
  });

  test('is the text even when it is empty, and counts zero tokens when none were reported', async () => {
    expect(await answerOf(done(output({ result: '', usage: undefined })))).toStrictEqual({
      ok: true,
      text: '',
      usage: {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        model: 'claude-code',
      },
    });
  });
});

describe('an answer that ended its turn', () => {
  test('is kept', async () => {
    expect(await answerOf(done(output({ stop_reason: 'end_turn' })))).toMatchObject({ ok: true });
  });
});

describe('the failures', () => {
  test('are unavailable when the process cannot be run, or ends with a code other than 0', async () => {
    const failing = setup(async () => {
      throw new Error('spawn claude ENOENT');
    });
    expect(await failing.model.complete(PROMPT)).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    for (const exitCode of [1, null]) {
      expect(await answerOf(done(output(), { exitCode }))).toStrictEqual({
        ok: false,
        error: 'unavailable',
      });
    }
  });

  test('are a timeout when the timeout killed it, whatever its code says', async () => {
    for (const exitCode of [null, 0]) {
      expect(await answerOf(done('', { exitCode, timedOut: true }))).toStrictEqual({
        ok: false,
        error: 'timeout',
      });
    }
  });

  test('are unavailable when Claude Code says the call was an error', async () => {
    expect(await answerOf(done(output({ is_error: true })))).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });

  test.each([
    ['output that is not JSON', 'no json'],
    ['output that is not an object', '[]'],
    ['no result', JSON.stringify({ is_error: false })],
    ['a result that is not text', JSON.stringify({ result: { a: 1 } })],
    [
      'an answer cut off by the token limit',
      JSON.stringify({ result: '{', stop_reason: 'max_tokens' }),
    ],
  ])('are an invalid reply for %s', async (_, stdout) => {
    expect(await answerOf(done(stdout))).toStrictEqual({ ok: false, error: 'invalid_reply' });
  });
});
