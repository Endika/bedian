import type { TextModel, TextResult } from '../../application/ai/TextModel';
import { isObject } from '../../domain/shared/schema';
import { count } from './jsonShape';
import { callOllama, type OllamaConfig, type OllamaFetch } from './ollamaChat';

const invalid: TextResult = { ok: false, error: 'invalid_reply' };

function readText(text: string, model: string): TextResult {
  let payload: unknown = null;
  try {
    payload = JSON.parse(text);
  } catch {
    // Not JSON: there is no payload, and it is refused as invalid below.
  }
  if (!isObject(payload) || !isObject(payload.message)) return invalid;
  if (typeof payload.message.content !== 'string' || payload.done_reason === 'length') {
    return invalid;
  }
  return {
    ok: true,
    text: payload.message.content,
    usage: {
      inputTokens: count(payload.prompt_eval_count),
      outputTokens: count(payload.eval_count),
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      model: `ollama:${model}`,
    },
  };
}

/** A text model that asks a model served by Ollama, constrained to answer in JSON. */
export function createOllamaTextModel(fetchUrl: OllamaFetch, config: OllamaConfig): TextModel {
  return {
    async complete({ system, user }): Promise<TextResult> {
      const reply = await callOllama(fetchUrl, config, 'json', system, user);
      return reply.ok ? readText(reply.text, config.model) : reply;
    },
  };
}
