import type { GameMasterAI, GameMasterResult, TurnRole } from '../../application/ai/GameMasterAI';
import { isObject } from '../../domain/shared/schema';
import { buildPrompt, readReply, replySchema } from './jsonReply';
import { count } from './jsonShape';
import { callOllama, type OllamaConfig, type OllamaFetch } from './ollamaChat';

const invalid: GameMasterResult = { ok: false, error: 'invalid_reply' };

function readTurn(text: string, model: string, role: TurnRole): GameMasterResult {
  let payload: unknown = null;
  try {
    payload = JSON.parse(text);
  } catch {
    // Not JSON: refused as invalid below.
  }
  if (!isObject(payload) || !isObject(payload.message)) return invalid;
  const reply =
    typeof payload.message.content === 'string' ? readReply(payload.message.content, role) : null;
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

export function createOllamaGameMaster(fetchUrl: OllamaFetch, config: OllamaConfig): GameMasterAI {
  return {
    async takeTurn({ role, ...asked }): Promise<GameMasterResult> {
      const { system, user } = buildPrompt(asked);
      const reply = await callOllama(fetchUrl, config, replySchema(asked), system, user);
      return reply.ok ? readTurn(reply.text, config.model, role) : reply;
    },
  };
}
