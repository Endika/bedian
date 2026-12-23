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
    expect(replySchema([roll, end])).toStrictEqual({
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

  test('allows no call at all when there are no tools', () => {
    expect((replySchema([]).properties as Record<string, unknown>).toolCalls).toStrictEqual({
      type: 'array',
      maxItems: 0,
    });
  });
});

const INSTRUCTIONS = [
  'You are the game master of a tabletop role-playing game. Answer with one JSON object and nothing else:',
  '{"narration": [blocks], "toolCalls": [calls]}',
  'A block is {"kind":"narration","text":"..."} or {"kind":"speech","speakerId":"...","text":"..."}.',
  'A call is {"id":"a short id of your own","name":"a tool name","arguments":{...}}; use no other tool than these:',
].join('\n');

describe('the prompt', () => {
  test('puts the instructions, the tools and the stable context in the system part and the rest apart', () => {
    expect(
      buildPrompt(
        [
          { kind: 'rules', content: 'R', cacheable: true },
          { kind: 'turns', content: 'T1', cacheable: false },
          { kind: 'scene', content: 'S', cacheable: true },
          { kind: 'turns', content: 'T2', cacheable: false },
        ],
        [roll, end],
      ),
    ).toStrictEqual({
      system: [
        INSTRUCTIONS,
        `- roll: Roll dice\n  arguments: ${JSON.stringify(rollInput)}`,
        `- end: End it\n  arguments: ${JSON.stringify(endInput)}`,
        'R\n\nS',
      ].join('\n\n'),
      user: 'T1\n\nT2',
    });
  });

  test('has no empty parts when nothing is stable or nothing changes', () => {
    expect(buildPrompt([{ kind: 'scene', content: 'S', cacheable: false }], [])).toStrictEqual({
      system: INSTRUCTIONS,
      user: 'S',
    });
    expect(buildPrompt([{ kind: 'rules', content: 'R', cacheable: true }], [])).toStrictEqual({
      system: `${INSTRUCTIONS}\n\nR`,
      user: '',
    });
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
      ),
    ).toStrictEqual({
      narration: [{ kind: 'narration', text: 'Hola' }],
      toolCalls: [
        { id: 'a', name: 'roll', arguments: { dice: '1d20' } },
        { id: 'b', name: 'end', arguments: 5 },
      ],
    });
  });

  test('has an empty narration when the model wrote none, and keeps one that is not a list for validation to refuse', () => {
    expect(readReply('{"toolCalls":[]}')).toStrictEqual({ narration: [], toolCalls: [] });
    expect(readReply('{"narration":"text","toolCalls":[]}')).toStrictEqual({
      narration: 'text',
      toolCalls: [],
    });
  });

  test.each([
    ['text that is not JSON', 'hola'],
    ['a list', '[]'],
    ['null', 'null'],
    ['no list of calls', '{"narration":[]}'],
    ['calls that are not a list', '{"toolCalls":{}}'],
    ['a call that is not an object', '{"toolCalls":[1]}'],
    ['a call without id', '{"toolCalls":[{"name":"roll"}]}'],
    ['a call with an id that is not text', '{"toolCalls":[{"id":1,"name":"roll"}]}'],
    ['a call without name', '{"toolCalls":[{"id":"a"}]}'],
    ['a call with a name that is not text', '{"toolCalls":[{"id":"a","name":2}]}'],
    ['one bad call among good ones', '{"toolCalls":[{"id":"a","name":"x"},3]}'],
  ])('refuses %s', (_, text) => {
    expect(readReply(text)).toBeNull();
  });
});
