import type { TextModel, TextResult } from '../../application/ai/TextModel';
import { isObject } from '../../domain/shared/schema';
import {
  type ClaudeRun,
  type ClaudeRunResult,
  claudeArgs,
  claudeUsage,
} from './claudeCodeGameMaster';

const invalid: TextResult = { ok: false, error: 'invalid_reply' };

function readText(stdout: string): TextResult {
  let payload: unknown = null;
  try {
    payload = JSON.parse(stdout);
  } catch {
    // Not JSON: there is no payload, and it is refused as invalid below.
  }
  if (!isObject(payload)) return invalid;
  if (payload.is_error === true) return { ok: false, error: 'unavailable' };
  if (typeof payload.result !== 'string' || payload.stop_reason === 'max_tokens') return invalid;
  return { ok: true, text: payload.result, usage: claudeUsage(payload.usage) };
}

/** A text model that asks the `claude` command (Claude Code in print mode), for the developer's own machine. */
export function createClaudeCodeTextModel(run: ClaudeRun): TextModel {
  return {
    async complete({ system, user }): Promise<TextResult> {
      let outcome: ClaudeRunResult;
      try {
        outcome = await run(claudeArgs(), `${system}\n\n${user}`);
      } catch {
        return { ok: false, error: 'unavailable' };
      }
      if (outcome.timedOut) return { ok: false, error: 'timeout' };
      if (outcome.exitCode !== 0) return { ok: false, error: 'unavailable' };
      return readText(outcome.stdout);
    },
  };
}
