import { describe, expect, test } from 'vitest';
import { notInRecord } from '../../../src/application/ai/narrationRecord';
import type { PublishedNarration } from '../../../src/application/ai/proposals';
import type {
  EventContent,
  GameActor,
  GameEvent,
} from '../../../src/application/gamelog/GameEvent';

const narration = (id: string, createdAt: string): PublishedNarration => ({
  id,
  blocks: [{ kind: 'narration', text: id }],
  names: {},
  edited: false,
  createdAt,
});

const person: GameActor = { kind: 'person', userId: 'ana' };

const event = (
  createdAt: string,
  content: EventContent = { kind: 'narration', text: 'x', speaker: null },
  actor: GameActor = person,
): GameEvent => ({ seq: 1, actor, visibility: 'all', createdAt, content });

const A = narration('a', '2027-05-31T10:00:00.123456+00:00');
const B = narration('b', '2027-05-31T10:05:00.000000+00:00');

describe('the narrations the record does not tell yet', () => {
  test('keeps them all when the record has nothing of them', () => {
    expect(notInRecord([A, B], [])).toStrictEqual([A, B]);
  });

  test('drops the one that a narration of a person made at the same instant', () => {
    expect(notInRecord([A, B], [event('2027-05-31T10:00:00.123456+00:00')])).toStrictEqual([B]);
  });

  test('reads the instant, not the text of the date', () => {
    expect(notInRecord([A], [event('2027-05-31T12:00:00.123456+02:00')])).toStrictEqual([]);
  });

  test('keeps the one whose instant is near but not the same', () => {
    expect(notInRecord([A], [event('2027-05-31T10:00:00.124+00:00')])).toStrictEqual([A]);
  });

  test('drops the one that a speech of a person made at the same instant', () => {
    const speech: EventContent = { kind: 'speech', tokenId: 't', name: 'Mara', text: 'x' };
    expect(notInRecord([A, B], [event(A.createdAt, speech)])).toStrictEqual([B]);
  });

  test('keeps the one whose speech is not of a person', () => {
    const speech: EventContent = { kind: 'speech', tokenId: 't', name: 'Mara', text: 'x' };
    expect(notInRecord([A], [event(A.createdAt, speech, { kind: 'ai_gm' })])).toStrictEqual([A]);
  });

  test('ignores an event that is not a narration', () => {
    const message: EventContent = { kind: 'message', style: 'speech', text: 'x' };
    expect(notInRecord([A], [event(A.createdAt, message)])).toStrictEqual([A]);
  });

  test('ignores a narration that is not of a person, such as the one of the AI game master', () => {
    const content: EventContent = { kind: 'narration', text: 'x', speaker: null };
    expect(notInRecord([A], [event(A.createdAt, content, { kind: 'ai_gm' })])).toStrictEqual([A]);
  });

  test('keeps a narration whose date cannot be read', () => {
    const odd = narration('odd', 'not a date');
    expect(notInRecord([odd], [event('also not a date')])).toStrictEqual([odd]);
  });
});
