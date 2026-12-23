import type { ContextBlock } from '../../application/ai/GameMasterAI';
import type { GmTool, RawToolCall } from '../../application/ai/toolSpec';
import { isObject } from '../../domain/shared/schema';
import { type JsonSchema, toolInputSchema } from './toolSchema';

/** What a model that has no tool calling of its own is asked to answer: the narration and the calls, as one JSON object. */
export type JsonReply = { narration: unknown; toolCalls: RawToolCall[] };

const idSchema: JsonSchema = { type: 'string', minLength: 1 };

const callSchema = (tool: GmTool): JsonSchema => ({
  type: 'object',
  properties: {
    id: idSchema,
    name: { type: 'string', enum: [tool.name] },
    arguments: toolInputSchema(tool),
  },
  required: ['id', 'name', 'arguments'],
  additionalProperties: false,
});

const blockSchema: JsonSchema = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['narration', 'speech'] },
    speakerId: { type: 'string' },
    text: { type: 'string' },
  },
  required: ['kind', 'text'],
  additionalProperties: false,
};

/** The schema of the whole reply, so a provider that can constrain its output does. */
export const replySchema = (tools: readonly GmTool[]): JsonSchema => ({
  type: 'object',
  properties: {
    narration: { type: 'array', items: blockSchema },
    toolCalls:
      tools.length === 0
        ? { type: 'array', maxItems: 0 }
        : { type: 'array', items: { anyOf: tools.map(callSchema) } },
  },
  required: ['narration', 'toolCalls'],
  additionalProperties: false,
});

const catalogue = (tool: GmTool): string =>
  `- ${tool.name}: ${tool.description}\n  arguments: ${JSON.stringify(toolInputSchema(tool))}`;

const INSTRUCTIONS = [
  'You are the game master of a tabletop role-playing game. Answer with one JSON object and nothing else:',
  '{"narration": [blocks], "toolCalls": [calls]}',
  'A block is {"kind":"narration","text":"..."} or {"kind":"speech","speakerId":"...","text":"..."}.',
  'A call is {"id":"a short id of your own","name":"a tool name","arguments":{...}}; use no other tool than these:',
].join('\n');

/**
 * The prompt for a model without tool calling of its own: the stable context after the
 * instructions and the catalogue, the context that changes apart.
 */
export function buildPrompt(
  context: readonly ContextBlock[],
  tools: readonly GmTool[],
): { system: string; user: string } {
  const text = (cacheable: boolean) =>
    context
      .filter((block) => block.cacheable === cacheable)
      .map((block) => block.content)
      .join('\n\n');
  return {
    system: [INSTRUCTIONS, ...tools.map(catalogue), text(true)]
      .filter((part) => part !== '')
      .join('\n\n'),
    user: text(false),
  };
}

function readCall(item: unknown): RawToolCall | null {
  if (!isObject(item) || typeof item.id !== 'string' || typeof item.name !== 'string') return null;
  return { id: item.id, name: item.name, arguments: item.arguments };
}

/** The reply a model wrote, or null when it is not a JSON object with a list of well formed calls. */
export function readReply(text: string): JsonReply | null {
  let payload: unknown = null;
  try {
    payload = JSON.parse(text);
  } catch {
    // Not JSON: there is no reply.
  }
  if (!isObject(payload) || !Array.isArray(payload.toolCalls)) return null;
  const toolCalls = payload.toolCalls.map(readCall);
  if (toolCalls.includes(null)) return null;
  return {
    narration: 'narration' in payload ? payload.narration : [],
    toolCalls: toolCalls as RawToolCall[],
  };
}
