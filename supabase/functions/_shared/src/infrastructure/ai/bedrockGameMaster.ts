// Generated from src/infrastructure/ai/bedrockGameMaster.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  ContextBlock,
  GameMasterAI,
  GameMasterRequest,
  GameMasterResult,
  GameMasterTurn,
  TurnRole,
} from '../../application/ai/GameMasterAI.ts';
import type { GmTool, RawToolCall } from '../../application/ai/toolSpec.ts';
import { isObject } from '../../domain/shared/schema.ts';
import { type BedrockConfig, type BedrockFetch, callConverse } from './bedrockConverse.ts';
import { count } from './jsonShape.ts';
import { type NarrationReading, readNarration } from './narrationReply.ts';
import { blockSchema, toolInputSchema } from './toolSchema.ts';

const toolSpec = (tool: GmTool) => ({
  toolSpec: {
    name: tool.name,
    description: tool.description,
    inputSchema: { json: toolInputSchema(tool) },
  },
});

/** Asked for a list as text, the model answers in prose, which cannot be told from its own thoughts. */
const TELL = 'tell_the_table';

const tellSpec = {
  toolSpec: {
    name: TELL,
    description:
      'Everything the table hears goes in here, as the list of blocks the rules ask for, and never as text outside of a tool. Send every action you already know you need together in one answer, not one by one. Send this once, in the same answer as the last actions or by itself when there is nothing left to do; an empty list says nothing.',
    inputSchema: {
      json: {
        type: 'object',
        properties: { blocks: { type: 'array', items: blockSchema } },
        required: ['blocks'],
        additionalProperties: false,
      },
    },
  },
};

const textBlock = (block: ContextBlock) => ({ text: block.content });

/** The cacheable prefix goes to `system` and ends in a cache point. */
function converseBody(
  config: BedrockConfig,
  context: readonly ContextBlock[],
  { tools, mustTell }: Pick<GameMasterRequest, 'tools' | 'mustTell'>,
) {
  const cacheable = context.filter((block) => block.cacheable);
  const rest = context.filter((block) => !block.cacheable);
  return {
    ...(cacheable.length > 0
      ? { system: [...cacheable.map(textBlock), { cachePoint: { type: 'default' } }] }
      : {}),
    messages: [{ role: 'user', content: rest.map(textBlock) }],
    toolConfig: {
      tools: [...tools.map(toolSpec), tellSpec],
      toolChoice: mustTell ? { tool: { name: TELL } } : { any: {} },
    },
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

function readTold(told: readonly RawToolCall[], role: TurnRole): NarrationReading {
  const lists = told.map(({ arguments: input }) => (isObject(input) ? input.blocks : null));
  const [only] = lists;
  if (typeof only === 'string') return readNarration(only, role);
  return { narration: lists.every(Array.isArray) ? lists.flat() : only, read: 'tool' };
}

function readText(text: string, role: TurnRole, acts: boolean): NarrationReading {
  const reading = readNarration(text, role);
  return acts && reading.read === 'refused:not_json' ? { narration: [], read: 'aside' } : reading;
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
  const calls: RawToolCall[] = [];
  for (const item of content) {
    if (!isObject(item)) return invalid;
    if (typeof item.text === 'string') {
      texts.push(item.text);
    } else if ('toolUse' in item) {
      const call = readToolCall(item);
      if (call === null) return invalid;
      calls.push(call);
    }
  }
  const told = calls.filter(({ name }) => name === TELL);
  const toolCalls = calls.filter(({ name }) => name !== TELL);
  const turn: GameMasterTurn = {
    ...(told.length > 0
      ? readTold(told, role)
      : readText(texts.join('\n'), role, toolCalls.length > 0)),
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

export function createBedrockGameMaster(
  config: BedrockConfig,
  fetchUrl: BedrockFetch,
  now: () => Date,
): GameMasterAI {
  return {
    async takeTurn({ role, context, ...asked }): Promise<GameMasterResult> {
      const reply = await callConverse(config, fetchUrl, now, converseBody(config, context, asked));
      return reply.ok ? readTurn(reply.payload, config.model, role) : reply;
    },
  };
}
