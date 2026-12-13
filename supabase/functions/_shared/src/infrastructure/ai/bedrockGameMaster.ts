// Generated from src/infrastructure/ai/bedrockGameMaster.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  ContextBlock,
  GameMasterAI,
  GameMasterResult,
  GameMasterTurn,
} from '../../application/ai/GameMasterAI.ts';
import type { GmTool, RawToolCall } from '../../application/ai/gmTools.ts';
import { signHeaders } from '../../server/aws/sigv4.ts';
import { count, isRecord } from './jsonShape.ts';
import { toolInputSchema } from './toolSchema.ts';

export type BedrockConfig = {
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  /** The model or inference profile to call, as an id or an ARN. */
  modelId: string;
  /** The name the ledger prices the usage by, which an inference profile ARN does not say. */
  model: string;
  maxOutputTokens: number;
  timeoutMs: number;
};

export type BedrockFetch = (
  url: string,
  init: { method: 'POST'; headers: Record<string, string>; body: string; signal: AbortSignal },
) => Promise<Response>;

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

const parse = (text: string): unknown => {
  let payload: unknown = null;
  try {
    payload = JSON.parse(text);
  } catch {
    // Not JSON: there is no payload, and readTurn refuses it as invalid.
  }
  return payload;
};

function readToolCall(item: Record<string, unknown>): RawToolCall | null {
  const use = item.toolUse;
  if (!isRecord(use) || typeof use.toolUseId !== 'string' || typeof use.name !== 'string') {
    return null;
  }
  return { id: use.toolUseId, name: use.name, arguments: use.input };
}

/** What the model said as plain text is a JSON list of blocks; text that is not JSON is left for validation to refuse. */
function readNarration(text: string): unknown {
  if (text === '') return [];
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function readTurn(payload: unknown, model: string): GameMasterResult {
  const invalid: GameMasterResult = { ok: false, error: 'invalid_reply' };
  if (!isRecord(payload)) return invalid;
  const { output, usage } = payload;
  const content = isRecord(output) && isRecord(output.message) ? output.message.content : null;
  if (
    !Array.isArray(content) ||
    !isRecord(usage) ||
    typeof usage.inputTokens !== 'number' ||
    typeof usage.outputTokens !== 'number'
  ) {
    return invalid;
  }
  let text = '';
  const toolCalls: RawToolCall[] = [];
  for (const item of content) {
    if (!isRecord(item)) return invalid;
    if (typeof item.text === 'string') {
      text += item.text;
    } else if ('toolUse' in item) {
      const call = readToolCall(item);
      if (call === null) return invalid;
      toolCalls.push(call);
    }
  }
  const turn: GameMasterTurn = {
    narration: readNarration(text),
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

/**
 * A game master that asks Amazon Bedrock, through the Converse API with a signed request. Errors
 * are short codes: nothing the service answered, no key and no prompt is kept in them.
 */
export function createBedrockGameMaster(
  config: BedrockConfig,
  fetchUrl: BedrockFetch,
  now: () => Date,
): GameMasterAI {
  const url = `https://bedrock-runtime.${config.region}.amazonaws.com/model/${encodeURIComponent(config.modelId)}/converse`;
  return {
    async takeTurn({ context, tools }): Promise<GameMasterResult> {
      const body = JSON.stringify(converseBody(config, context, tools));
      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, config.timeoutMs);
      try {
        const headers = await signHeaders({
          method: 'POST',
          url,
          headers: { 'content-type': 'application/json' },
          body,
          region: config.region,
          service: 'bedrock',
          at: now(),
          credentials: config,
        });
        const response = await fetchUrl(url, {
          method: 'POST',
          headers,
          body,
          signal: controller.signal,
        });
        if (!response.ok) return { ok: false, error: 'unavailable' };
        const text = await response.text();
        return readTurn(parse(text), config.model);
      } catch {
        return { ok: false, error: timedOut ? 'timeout' : 'unavailable' };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
