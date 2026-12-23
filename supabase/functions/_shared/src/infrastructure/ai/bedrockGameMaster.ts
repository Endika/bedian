// Generated from src/infrastructure/ai/bedrockGameMaster.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  ContextBlock,
  GameMasterAI,
  GameMasterResult,
  GameMasterTurn,
  TurnRole,
} from '../../application/ai/GameMasterAI.ts';
import type { GmTool, RawToolCall } from '../../application/ai/toolSpec.ts';
import { isObject } from '../../domain/shared/schema.ts';
import { type BedrockConfig, type BedrockFetch, callConverse } from './bedrockConverse.ts';
import { count } from './jsonShape.ts';
import { readNarration } from './narrationReply.ts';
import { toolInputSchema } from './toolSchema.ts';

const toolSpec = (tool: GmTool) => ({
  toolSpec: {
    name: tool.name,
    description: tool.description,
    inputSchema: { json: toolInputSchema(tool) },
  },
});

const textBlock = (block: ContextBlock) => ({ text: block.content });

/** The cacheable prefix goes to `system` and ends in a cache point; the rest is the one user message. */
function converseBody(
  config: BedrockConfig,
  context: readonly ContextBlock[],
  tools: readonly GmTool[],
) {
  const cacheable = context.filter((block) => block.cacheable);
  const rest = context.filter((block) => !block.cacheable);
  return {
    ...(cacheable.length > 0
      ? { system: [...cacheable.map(textBlock), { cachePoint: { type: 'default' } }] }
      : {}),
    messages: [{ role: 'user', content: rest.map(textBlock) }],
    toolConfig: { tools: tools.map(toolSpec) },
    inferenceConfig: { maxTokens: config.maxOutputTokens },
  };
}

function readToolCall(item: Record<string, unknown>): RawToolCall | null {
  const use = item.toolUse;
  if (!isObject(use) || typeof use.toolUseId !== 'string' || typeof use.name !== 'string') {
    return null;
  }
  return { id: use.toolUseId, name: use.name, arguments: use.input };
}

function readTurn(payload: unknown, model: string, role: TurnRole): GameMasterResult {
  const invalid: GameMasterResult = { ok: false, error: 'invalid_reply' };
  if (!isObject(payload)) return invalid;
  const { output, usage } = payload;
  const content = isObject(output) && isObject(output.message) ? output.message.content : null;
  if (
    !Array.isArray(content) ||
    !isObject(usage) ||
    typeof usage.inputTokens !== 'number' ||
    typeof usage.outputTokens !== 'number'
  ) {
    return invalid;
  }
  const texts: string[] = [];
  const toolCalls: RawToolCall[] = [];
  for (const item of content) {
    if (!isObject(item)) return invalid;
    if (typeof item.text === 'string') {
      texts.push(item.text);
    } else if ('toolUse' in item) {
      const call = readToolCall(item);
      if (call === null) return invalid;
      toolCalls.push(call);
    }
  }
  const turn: GameMasterTurn = {
    ...readNarration(texts.join('\n'), role),
    toolCalls,
    usage: {
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cacheReadTokens: count(usage.cacheReadInputTokens),
      cacheWriteTokens: count(usage.cacheWriteInputTokens),
      model,
    },
  };
  return { ok: true, turn };
}

/** A game master that asks Amazon Bedrock, through the Converse API with a signed request. */
export function createBedrockGameMaster(
  config: BedrockConfig,
  fetchUrl: BedrockFetch,
  now: () => Date,
): GameMasterAI {
  return {
    async takeTurn({ role, context, tools }): Promise<GameMasterResult> {
      const reply = await callConverse(config, fetchUrl, now, converseBody(config, context, tools));
      return reply.ok ? readTurn(reply.payload, config.model, role) : reply;
    },
  };
}
