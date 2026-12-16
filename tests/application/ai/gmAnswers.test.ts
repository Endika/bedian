import { describe, expect, test } from 'vitest';
import { gmAnswerFromJson } from '../../../src/application/ai/gmAnswers';

const answer = (overrides: object = {}) => ({
  actor: 'ia',
  steps: 2,
  stop: 'done',
  blocks: [
    { kind: 'narration', text: 'The orc growls.' },
    { kind: 'speech', speakerId: 'npc', text: 'Halt!' },
  ],
  spoke: [{ type: 'Spoke', speakerId: 'npc', text: 'Halt!' }],
  tools: [
    { id: 'a', name: 'move_token', ok: true, data: { version: 8, cost: 10 } },
    { id: 'b', name: null, ok: false, code: 'invalid_call', data: {} },
    {
      id: 'c',
      name: 'move_token',
      ok: false,
      code: 'move_refused',
      data: { reason: 'too_far', step: 2, flag: true, none: null },
    },
  ],
  ...overrides,
});

describe('gmAnswerFromJson', () => {
  test('reads a whole answer as it is', () => {
    expect(gmAnswerFromJson(answer())).toStrictEqual({ ...answer(), refused: false });
  });

  test.each([
    'done',
    'max_steps',
    'time_budget',
    'unavailable',
    'out_of_budget',
    'invalid_reply',
    'timeout',
  ])('knows the stop %s', (stop) => {
    expect(gmAnswerFromJson(answer({ stop }))?.stop).toBe(stop);
  });

  test.each([
    ['another actor', { actor: 'human' }],
    ['a stop it does not know', { stop: 'tired' }],
    ['steps that are not an integer', { steps: 1.5 }],
    ['blocks of an unknown kind', { blocks: [{ kind: 'shout', text: 'x' }] }],
    ['a speech without a speaker', { blocks: [{ kind: 'speech', text: 'x' }] }],
    ['a spoke of another type', { spoke: [{ type: 'Said', speakerId: 'n', text: 'x' }] }],
    ['a success that says it failed', { tools: [{ id: 'a', name: 'x', ok: 'yes', data: {} }] }],
    [
      'a call whose ok is not a boolean',
      { tools: [{ id: 'a', name: 'x', ok: 'yes', code: 'x', data: {} }] },
    ],
    ['a failure without a code', { tools: [{ id: 'a', name: 'x', ok: false, data: {} }] }],
    ['a success with a code', { tools: [{ id: 'a', name: 'x', ok: true, code: 'x', data: {} }] }],
    [
      'tool data that is not scalar',
      { tools: [{ id: 'a', name: 'x', ok: true, data: { a: [] } }] },
    ],
    ['tool data that is an object', { tools: [{ id: 'a', name: 'x', ok: true, data: { a: {} } }] }],
    ['a tool that is not an object', { tools: [null] }],
    ['a refused that is not a boolean', { refused: 'no' }],
    ['an extra field', { extra: 1 }],
  ])('refuses %s', (_name, overrides) => {
    expect(gmAnswerFromJson(answer(overrides))).toBeNull();
  });

  test('reads the refused flag when the function sends it, and takes it as false when it does not', () => {
    expect(gmAnswerFromJson(answer({ refused: true }))?.refused).toBe(true);
    expect(gmAnswerFromJson(answer({ refused: false }))?.refused).toBe(false);
    expect(gmAnswerFromJson(answer())?.refused).toBe(false);
  });

  test('refuses what is not an object', () => {
    for (const raw of [null, undefined, 'x', 3, []]) expect(gmAnswerFromJson(raw)).toBeNull();
  });
});
