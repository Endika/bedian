import { describe, expect, test } from 'vitest';
import type { GmTool } from '../../../src/application/ai/toolSpec';
import { buildPrompt, readReply, replySchema } from '../../../src/infrastructure/ai/jsonReply';

const roll: GmTool = {
  name: 'roll',
  description: 'Roll dice',
  args: { dice: { type: 'dice', description: 'what to roll', required: true } },
};
const end: GmTool = { name: 'end', description: 'End it', args: {} };

const rollInput = {
  type: 'object',
  properties: { dice: { type: 'string', description: 'what to roll' } },
  required: ['dice'],
  additionalProperties: false,
};
const endInput = { type: 'object', properties: {}, required: [], additionalProperties: false };

const callOf = (name: string, input: object) => ({
  type: 'object',
  properties: {
    id: { type: 'string', minLength: 1 },
    name: { type: 'string', enum: [name] },
    arguments: input,
  },
  required: ['id', 'name', 'arguments'],
  additionalProperties: false,
});

describe('the reply schema', () => {
  test('is an object with a list of blocks and a list of calls, each call tied to one tool', () => {
    expect(replySchema({ tools: [roll, end] })).toStrictEqual({
      type: 'object',
      properties: {
        narration: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: ['narration', 'speech'] },
              speakerId: { type: 'string' },
              text: { type: 'string' },
            },
            required: ['kind', 'text'],
            additionalProperties: false,
          },
        },
        toolCalls: {
          type: 'array',
          items: { anyOf: [callOf('roll', rollInput), callOf('end', endInput)] },
        },
      },
      required: ['narration', 'toolCalls'],
      additionalProperties: false,
    });
  });

  test('allows no call at all when there are no tools, or when it must tell', () => {
    for (const asked of [{ tools: [] }, { tools: [roll], mustTell: true }]) {
      expect((replySchema(asked).properties as Record<string, unknown>).toolCalls).toStrictEqual({
        type: 'array',
        maxItems: 0,
      });
    }
  });
});

const INSTRUCTIONS = [
  'Answer with one JSON object and nothing else:',
  '{"narration": [blocks], "toolCalls": [calls]}',
  'A block is {"kind":"narration","text":"..."} or {"kind":"speech","speakerId":"...","text":"..."}.',
  'A call is {"id":"a short id of your own","name":"a tool name","arguments":{...}}; use no other tool than these:',
].join('\n');

const TELLING = expect.stringMatching(/never your own thoughts.*together in one answer/);

describe('the prompt', () => {
  test('puts the instructions, the tools and the stable context in the system part and the rest apart', () => {
    const { system, user } = buildPrompt({
      context: [
        { kind: 'rules', content: 'R', cacheable: true },
        { kind: 'turns', content: 'T1', cacheable: false },
        { kind: 'scene', content: 'S', cacheable: true },
        { kind: 'turns', content: 'T2', cacheable: false },
      ],
      tools: [roll, end],
    });
    expect(system.split('\n\n')).toStrictEqual([
      INSTRUCTIONS,
      `- roll: Roll dice\n  arguments: ${JSON.stringify(rollInput)}`,
      `- end: End it\n  arguments: ${JSON.stringify(endInput)}`,
      TELLING,
      'R',
      'S',
    ]);
    expect(user).toBe('T1\n\nT2');
  });

  test('has no empty parts when nothing is stable or nothing changes', () => {
    const scene = buildPrompt({
      context: [{ kind: 'scene', content: 'S', cacheable: false }],
      tools: [],
    });
    expect(scene.system.split('\n\n')).toStrictEqual([INSTRUCTIONS, TELLING]);
    expect(scene.user).toBe('S');
    const rules = buildPrompt({
      context: [{ kind: 'rules', content: 'R', cacheable: true }],
      tools: [],
    });
    expect(rules.user).toBe('');
  });

  test('says that only the telling is left, without touching what is stable', () => {
    const asked = {
      context: [{ kind: 'scene', content: 'S', cacheable: false } as const],
      tools: [end],
    };
    const { system, user } = buildPrompt({ ...asked, mustTell: true });
    expect(system).toBe(buildPrompt(asked).system);
    expect(user).toBe(
      'S\n\nNothing is left to do in this turn: send no calls, only the narration.',
    );
  });
});

describe('reading the reply', () => {
  test('takes the narration as it is and the calls with their id, name and arguments', () => {
    expect(
      readReply(
        JSON.stringify({
          narration: [{ kind: 'narration', text: 'Hola' }],
          toolCalls: [
            { id: 'a', name: 'roll', arguments: { dice: '1d20' } },
            { id: 'b', name: 'end', arguments: 5, extra: true },
          ],
        }),
        'gm',
      ),
    ).toStrictEqual({
      narration: [{ kind: 'narration', text: 'Hola' }],
      read: 'json',
      toolCalls: [
        { id: 'a', name: 'roll', arguments: { dice: '1d20' } },
        { id: 'b', name: 'end', arguments: 5 },
      ],
    });
  });

  test('has an empty narration when the model wrote none, and keeps one that is not a list for validation to refuse', () => {
    expect(readReply('{"toolCalls":[]}', 'gm')).toStrictEqual({
      narration: [],
      read: 'json',
      toolCalls: [],
    });
    expect(readReply('{"narration":"text","toolCalls":[]}', 'gm')).toStrictEqual({
      narration: 'text',
      read: 'json',
      toolCalls: [],
    });
  });

  test.each([
    ['a call with an id that is not text', '{"toolCalls":[{"id":1,"name":"roll"}]}'],
    ['a call with a name that is not text', '{"toolCalls":[{"id":"a","name":2}]}'],
    ['no list of calls', '{"narration":[]}'],
  ])('refuses %s', (_, text) => {
    expect(readReply(text, 'gm')).toBeNull();
  });
});
