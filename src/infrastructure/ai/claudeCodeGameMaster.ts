import type { GameMasterAI, GameMasterResult, TokenUsage } from '../../application/ai/GameMasterAI';
import { isObject } from '../../domain/shared/schema';
import { buildPrompt, type JsonReply, readReply, replySchema } from './jsonReply';
import { count } from './jsonShape';

/** How a `claude` process ended: its exit code (null if it was killed), what it wrote and whether the timeout killed it. */
export type ClaudeRunResult = { exitCode: number | null; stdout: string; timedOut: boolean };

/** Runs `claude` with these arguments and this standard input; the real one spawns the process. */
export type ClaudeRun = (args: readonly string[], stdin: string) => Promise<ClaudeRunResult>;

export const CLAUDE_CODE_MODEL = 'claude-code';

/** The model of production, so that a table played here is a fair trial of one played there. */
const PLAYED_MODEL = 'claude-sonnet-4-6';

const ROLE =
  'You are the engine of a tabletop role-playing game master. You answer only with the JSON asked for.';

/** One print-mode call with no tools, no MCP servers, no settings and no session kept on disk. */
export const claudeArgs = (schema?: object): string[] => [
  '-p',
  '--model',
  PLAYED_MODEL,
  '--output-format',
  'json',
  '--tools',
  '',
  '--strict-mcp-config',
  '--setting-sources',
  '',
  '--no-session-persistence',
  '--system-prompt',
  ROLE,
  ...(schema === undefined ? [] : ['--json-schema', JSON.stringify(schema)]),
];

const invalid: GameMasterResult = { ok: false, error: 'invalid_reply' };

/** The tokens `claude` reports in its JSON answer; what it did not report is 0. */
export function claudeUsage(reported: unknown): TokenUsage {
  const usage = isObject(reported) ? reported : {};
  return {
    inputTokens: count(usage.input_tokens),
    outputTokens: count(usage.output_tokens),
    cacheReadTokens: count(usage.cache_read_input_tokens),
    cacheWriteTokens: count(usage.cache_creation_input_tokens),
    model: CLAUDE_CODE_MODEL,
  };
}

function readTurn(stdout: string): GameMasterResult {
  let payload: unknown = null;
  try {
    payload = JSON.parse(stdout);
  } catch {
    // Not JSON: there is no payload, and it is refused as invalid below.
  }
  if (!isObject(payload)) return invalid;
  if (payload.is_error === true) return { ok: false, error: 'unavailable' };
  const reply: JsonReply | null =
    typeof payload.result === 'string' ? readReply(payload.result) : null;
  if (reply === null) return invalid;
  return { ok: true, turn: { ...reply, usage: claudeUsage(payload.usage) } };
}

/**
 * A game master that asks the `claude` command (Claude Code in print mode), for playing on the
 * developer's own machine. The whole prompt goes in through standard input.
 */
export function createClaudeCodeGameMaster(run: ClaudeRun): GameMasterAI {
  return {
    async takeTurn({ context, tools }): Promise<GameMasterResult> {
      const { system, user } = buildPrompt(context, tools);
      let outcome: ClaudeRunResult;
      try {
        outcome = await run(claudeArgs(replySchema(tools)), `${system}\n\n${user}`);
      } catch {
        return { ok: false, error: 'unavailable' };
      }
      if (outcome.timedOut) return { ok: false, error: 'timeout' };
      if (outcome.exitCode !== 0) return { ok: false, error: 'unavailable' };
      return readTurn(outcome.stdout);
    },
  };
}
