import { expect, test } from 'vitest';
import { gmAnswerFromJson } from '../../../src/application/ai/gmAnswers';
import { takesMore, tolerated } from '../../domain/shared/tolerated';

const answer = {
  actor: 'ia',
  steps: 2,
  stop: 'done',
  blocks: [
    { kind: 'narration', text: 'The orc growls.' },
    { kind: 'speech', speakerId: 'npc', text: 'Halt!' },
  ],
  spoke: [{ type: 'Spoke', speakerId: 'npc', text: 'Halt!' }],
  tools: [
    {
      id: 'a',
      name: 'move_token',
      ok: true,
      data: { version: 8, note: 'x', flag: true, no: null },
    },
    { id: 'b', name: null, ok: false, code: 'invalid_call', data: {} },
  ],
  refused: true,
};

test('a turn is read whole and strictly, but an older function does not say whether it was refused', () => {
  expect(gmAnswerFromJson(answer)).toStrictEqual(answer);
  const ofData = (path: string) => path.startsWith('tools.0.data.');
  expect(tolerated(gmAnswerFromJson, answer).filter((path) => !ofData(path))).toStrictEqual([
    'refused?',
  ]);
  expect(takesMore(gmAnswerFromJson, answer)).toStrictEqual(['tools.0.data', 'tools.1.data']);
  const { refused: _refused, ...older } = answer;
  expect(gmAnswerFromJson(older)?.refused).toBe(false);
  expect(gmAnswerFromJson(null)).toBeNull();
});

test('a turn stops for one of the reasons, and a tool that worked has no code', () => {
  const stops = 'done max_steps time_budget unavailable out_of_budget invalid_reply timeout';
  for (const stop of stops.split(' '))
    expect(gmAnswerFromJson({ ...answer, stop })?.stop).toBe(stop);
  const [worked, failed] = answer.tools;
  for (const over of [
    { stop: 'tired' },
    { actor: 'human' },
    { spoke: [{ ...answer.spoke[0], type: 'Said' }] },
    { tools: [{ ...worked, code: 'x' }] },
    { tools: [{ ...failed, ok: 'no' }] },
    { tools: [{ ...worked, data: { a: [] } }] },
    { tools: [null] },
  ]) {
    expect(gmAnswerFromJson({ ...answer, ...over })).toBeNull();
  }
});
