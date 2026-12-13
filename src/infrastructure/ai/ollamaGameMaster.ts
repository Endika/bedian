import type { GameMasterAI, GameMasterResult } from '../../application/ai/GameMasterAI';
import { buildPrompt, readReply, replySchema } from './jsonReply';
import { count, isRecord } from './jsonShape';

export type OllamaConfig = {
  model: string;
  /** Where Ollama listens, for instance `http://127.0.0.1:11434`. */
  url: string;
  maxOutputTokens: number;
  /** The context window to ask for: Ollama's default is too small for the rules and the scene. */
  contextTokens: number;
  timeoutMs: number;
};

export type OllamaFetch = (
  url: string,
  init: { method: 'POST'; headers: Record<string, string>; body: string; signal: AbortSignal },
) => Promise<Response>;

const invalid: GameMasterResult = { ok: false, error: 'invalid_reply' };

function readTurn(text: string, model: string): GameMasterResult {
  let payload: unknown = null;
  try {
    payload = JSON.parse(text);
  } catch {
    // Not JSON: there is no payload, and it is refused as invalid below.
  }
  if (!isRecord(payload) || !isRecord(payload.message)) return invalid;
  const reply =
    typeof payload.message.content === 'string' ? readReply(payload.message.content) : null;
  if (reply === null) return invalid;
  return {
    ok: true,
    turn: {
      ...reply,
      usage: {
        inputTokens: count(payload.prompt_eval_count),
        outputTokens: count(payload.eval_count),
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        model: `ollama:${model}`,
      },
    },
  };
}

/** A game master that asks a model served by Ollama, constrained to the reply schema. */
export function createOllamaGameMaster(fetchUrl: OllamaFetch, config: OllamaConfig): GameMasterAI {
  const endpoint = new URL('/api/chat', config.url).href;
  return {
    async takeTurn({ context, tools }): Promise<GameMasterResult> {
      const { system, user } = buildPrompt(context, tools);
      const body = JSON.stringify({
        model: config.model,
        stream: false,
        format: replySchema(tools),
        options: { num_predict: config.maxOutputTokens, num_ctx: config.contextTokens },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      });
      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, config.timeoutMs);
      try {
        const response = await fetchUrl(endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body,
          signal: controller.signal,
        });
        if (!response.ok) return { ok: false, error: 'unavailable' };
        return readTurn(await response.text(), config.model);
      } catch {
        return { ok: false, error: timedOut ? 'timeout' : 'unavailable' };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
