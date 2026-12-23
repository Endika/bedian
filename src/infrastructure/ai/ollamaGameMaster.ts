import type { GameMasterAI, GameMasterResult } from '../../application/ai/GameMasterAI';
import { isObject } from '../../domain/shared/schema';
import { buildPrompt, readReply, replySchema } from './jsonReply';
import { count } from './jsonShape';
import { callOllama, type OllamaConfig, type OllamaFetch } from './ollamaChat';

const invalid: GameMasterResult = { ok: false, error: 'invalid_reply' };

function readTurn(text: string, model: string): GameMasterResult {
  let payload: unknown = null;
  try {
    payload = JSON.parse(text);
  } catch {
    // Not JSON: there is no payload, and it is refused as invalid below.
  }
  if (!isObject(payload) || !isObject(payload.message)) return invalid;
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
  return {
    async takeTurn({ context, tools }): Promise<GameMasterResult> {
      const { system, user } = buildPrompt(context, tools);
      const reply = await callOllama(fetchUrl, config, replySchema(tools), system, user);
      return reply.ok ? readTurn(reply.text, config.model) : reply;
    },
  };
}
