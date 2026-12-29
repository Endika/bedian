import type {
  GameMasterRequest,
  GameMasterTurn,
  TurnRole,
} from '../../application/ai/GameMasterAI';
import type { GmTool, RawToolCall } from '../../application/ai/toolSpec';
import { isObject } from '../../domain/shared/schema';
import { readNarration } from './narrationReply';
import { blockSchema, type JsonSchema, toolInputSchema } from './toolSchema';

/** For models without tool calling of their own. */
export type JsonReply = Pick<GameMasterTurn, 'narration' | 'read' | 'toolCalls'>;

type Asked = Pick<GameMasterRequest, 'context' | 'tools' | 'mustTell'>;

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

/** So a provider that can constrain its output does; when it must tell, there is no call to send. */
export const replySchema = ({ tools, mustTell }: Omit<Asked, 'context'>): JsonSchema => ({
  type: 'object',
  properties: {
    narration: { type: 'array', items: blockSchema },
    toolCalls:
      tools.length === 0 || mustTell
        ? { type: 'array', maxItems: 0 }
        : { type: 'array', items: { anyOf: tools.map(callSchema) } },
  },
  required: ['narration', 'toolCalls'],
  additionalProperties: false,
});

const catalogue = (tool: GmTool): string =>
  `- ${tool.name}: ${tool.description}\n  arguments: ${JSON.stringify(toolInputSchema(tool))}`;

const INSTRUCTIONS = [
  'Answer with one JSON object and nothing else:',
  '{"narration": [blocks], "toolCalls": [calls]}',
  'A block is {"kind":"narration","text":"..."} or {"kind":"speech","speakerId":"...","text":"..."}.',
  'A call is {"id":"a short id of your own","name":"a tool name","arguments":{...}}; use no other tool than these:',
].join('\n');

/** What a model with tools of its own is told by the one it speaks with. */
const TELLING =
  'Everything the table hears goes in "narration", and never your own thoughts. Send every action you already know you need together in one answer, not one by one. Narrate once, in the same answer as the last actions or by itself when there is nothing left to do; an empty list says nothing.';

const MUST_TELL = 'Nothing is left to do in this turn: send no calls, only the narration.';

/** The stable context goes after the instructions and catalogue; the changing one apart. */
export function buildPrompt({ context, tools, mustTell }: Asked): {
  system: string;
  user: string;
} {
  const text = (cacheable: boolean) =>
    context
      .filter((block) => block.cacheable === cacheable)
      .map((block) => block.content)
      .join('\n\n');
  return {
    system: [INSTRUCTIONS, ...tools.map(catalogue), TELLING, text(true)]
      .filter((part) => part !== '')
      .join('\n\n'),
    user: mustTell ? `${text(false)}\n\n${MUST_TELL}` : text(false),
  };
}

function readCall(item: unknown): RawToolCall | null {
  if (!isObject(item) || typeof item.id !== 'string' || typeof item.name !== 'string') return null;
  return { id: item.id, name: item.name, arguments: item.arguments };
}

/**
 * Null when it is an object without a list of well formed calls. What is no such object is read as the
 * words of the model, so that it is asked again, or heard if it is a companion.
 */
export function readReply(text: string, role: TurnRole): JsonReply | null {
  let payload: unknown = null;
  try {
    payload = JSON.parse(text);
  } catch {
    // Not JSON: words.
  }
  if (!isObject(payload)) return { ...readNarration(text, role), toolCalls: [] };
  if (!Array.isArray(payload.toolCalls)) return null;
  const toolCalls = payload.toolCalls.map(readCall);
  if (toolCalls.includes(null)) return null;
  return {
    narration: 'narration' in payload ? payload.narration : [],
    read: 'json',
    toolCalls: toolCalls as RawToolCall[],
  };
}
