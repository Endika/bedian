// Generated from src/infrastructure/ai/bedrockTextModel.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TextModel, TextResult } from '../../application/ai/TextModel.ts';
import { isObject } from '../../domain/shared/schema.ts';
import { type BedrockConfig, type BedrockFetch, callConverse } from './bedrockConverse.ts';
import { count } from './jsonShape.ts';

const invalid: TextResult = { ok: false, error: 'invalid_reply' };

function readText(payload: unknown, model: string): TextResult {
  if (!isObject(payload)) return invalid;
  const { output, usage } = payload;
  // The answer was cut off, so it is not a whole dossier: the call is paid, but never asked again.
  if (payload.stopReason === 'max_tokens') return invalid;
  const content = isObject(output) && isObject(output.message) ? output.message.content : null;
  if (
    !Array.isArray(content) ||
    !isObject(usage) ||
    typeof usage.inputTokens !== 'number' ||
    typeof usage.outputTokens !== 'number'
  ) {
    return invalid;
  }
  let text = '';
  for (const item of content) {
    if (!isObject(item)) return invalid;
    if (typeof item.text === 'string') text += item.text;
  }
  return {
    ok: true,
    text,
    usage: {
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cacheReadTokens: count(usage.cacheReadInputTokens),
      cacheWriteTokens: count(usage.cacheWriteInputTokens),
      model,
    },
  };
}

/** A model that answers a prompt with text, asked of Amazon Bedrock through the Converse API. */
export function createBedrockTextModel(
  config: BedrockConfig,
  fetchUrl: BedrockFetch,
  now: () => Date,
): TextModel {
  return {
    async complete({ system, user }): Promise<TextResult> {
      const reply = await callConverse(config, fetchUrl, now, {
        system: [{ text: system }],
        messages: [{ role: 'user', content: [{ text: user }] }],
        inferenceConfig: { maxTokens: config.maxOutputTokens },
      });
      return reply.ok ? readText(reply.payload, config.model) : reply;
    },
  };
}
