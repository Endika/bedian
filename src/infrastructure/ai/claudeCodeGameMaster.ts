import type {
  GameMasterAI,
  GameMasterResult,
  TokenUsage,
  TurnRole,
} from '../../application/ai/GameMasterAI';
import { isObject } from '../../domain/shared/schema';
import { buildPrompt, type JsonReply, readReply, replySchema } from './jsonReply';
import { count } from './jsonShape';

/** `exitCode` is null if the process was killed. */
export type ClaudeRunResult = { exitCode: number | null; stdout: string; timedOut: boolean };

export type ClaudeRun = (args: readonly string[], stdin: string) => Promise<ClaudeRunResult>;

export const CLAUDE_CODE_MODEL = 'claude-code';

/** Production's model, so a table played here is a fair trial. */
const PLAYED_MODEL = 'claude-sonnet-4-6';

const ROLE =
  'You are the engine of a tabletop role-playing game. You answer only with the JSON asked for.';

/** No tools, MCP servers, settings or session on disk. */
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

/** What is not reported counts as 0. */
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

function readTurn(stdout: string, role: TurnRole): GameMasterResult {
  let payload: unknown = null;
  try {
    payload = JSON.parse(stdout);
  } catch {
    // Not JSON: refused as invalid below.
  }
  if (!isObject(payload)) return invalid;
  if (payload.is_error === true) return { ok: false, error: 'unavailable' };
  const reply: JsonReply | null =
    typeof payload.result === 'string' ? readReply(payload.result, role) : null;
  if (reply === null) return invalid;
  return { ok: true, turn: { ...reply, usage: claudeUsage(payload.usage) } };
}

/** For the developer's machine; the prompt goes in through stdin. */
export function createClaudeCodeGameMaster(run: ClaudeRun): GameMasterAI {
  return {
    async takeTurn({ role, ...asked }): Promise<GameMasterResult> {
      const { system, user } = buildPrompt(asked);
      let outcome: ClaudeRunResult;
      try {
        outcome = await run(claudeArgs(replySchema(asked)), `${system}\n\n${user}`);
      } catch {
        return { ok: false, error: 'unavailable' };
      }
      if (outcome.timedOut) return { ok: false, error: 'timeout' };
      if (outcome.exitCode !== 0) return { ok: false, error: 'unavailable' };
      return readTurn(outcome.stdout, role);
    },
  };
}
