import { describe, expect, it } from 'vitest';
import type { PublishedNarration } from '../../../../src/application/ai/proposals';
import {
  narrationLines,
  speechEvents,
  speechMessages,
} from '../../../../src/application/board/table/spokenLines';
import type {
  EventContent,
  GameActor,
  GameEvent,
} from '../../../../src/application/gamelog/GameEvent';

const narration = (id: string, blocks: PublishedNarration['blocks']): PublishedNarration => ({
  id,
  blocks,
  names: {},
  edited: false,
  createdAt: '2027-04-10T10:00:00+00:00',
});

describe('narrationLines', () => {
  it('has the speech blocks of each narration, oldest first, keyed by narration and place', () => {
    const given = [
      narration('n2', [{ kind: 'speech', speakerId: 'orc', text: 'Otra vez' }]),
      narration('n1', [
        { kind: 'narration', text: 'La puerta cruje.' },
        { kind: 'speech', speakerId: 'orc', text: 'Grr' },
        { kind: 'speech', speakerId: 'elf', text: 'Hola' },
      ]),
    ];
    const lines = narrationLines(given);
    expect(given.map(({ id }) => id)).toEqual(['n2', 'n1']);
    expect(lines).toEqual([
      { key: 'narration:n1:1', speaker: { token: 'orc' }, text: 'Grr' },
      { key: 'narration:n1:2', speaker: { token: 'elf' }, text: 'Hola' },
      { key: 'narration:n2:0', speaker: { token: 'orc' }, text: 'Otra vez' },
    ]);
  });

  it('has nothing for plain narration', () => {
    expect(narrationLines([narration('n', [{ kind: 'narration', text: 'Llueve.' }])])).toEqual([]);
  });
});

const event = (
  seq: number,
  content: EventContent,
  actor: GameActor = { kind: 'person', userId: 'u1' },
  visibility: GameEvent['visibility'] = 'all',
): GameEvent => ({ seq, actor, visibility, createdAt: '2027-04-10T10:00:00+00:00', content });

describe('speechMessages', () => {
  it('has what a person says in character, as their character', () => {
    expect(speechMessages([event(4, { kind: 'message', style: 'speech', text: 'Hola' })])).toEqual([
      { key: 'event:4', speaker: { person: 'u1' }, text: 'Hola' },
    ]);
  });

  it('has the token a message names as its speaker', () => {
    expect(
      speechMessages([
        event(4, { kind: 'message', style: 'speech', text: 'Hola', tokenId: 'pipo-2' }),
      ]),
    ).toEqual([{ key: 'event:4', speaker: { token: 'pipo-2' }, text: 'Hola' }]);
  });

  it.each(['action', 'ooc'] as const)('leaves out a message of style %s', (style) => {
    expect(speechMessages([event(1, { kind: 'message', style, text: 'x' })])).toEqual([]);
  });

  it('leaves out what is not a message', () => {
    expect(speechMessages([event(1, { kind: 'narration', text: 'x', speaker: null })])).toEqual([]);
  });

  it('leaves out what a game master or a companion writes', () => {
    const content: EventContent = { kind: 'message', style: 'speech', text: 'x' };
    expect(speechMessages([event(1, content, { kind: 'ai_gm' })])).toEqual([]);
    expect(speechMessages([event(2, content, { kind: 'companion', seatId: 's' })])).toEqual([]);
  });

  it('leaves out what is not for everyone', () => {
    const content: EventContent = { kind: 'message', style: 'speech', text: 'x' };
    expect(speechMessages([event(1, content, undefined, 'gm')])).toEqual([]);
    expect(speechMessages([event(2, content, undefined, 'person')])).toEqual([]);
  });
});

describe('speechEvents', () => {
  it('has what each speech event makes its token say, whoever wrote it', () => {
    const content = (text: string): EventContent => ({
      kind: 'speech',
      tokenId: 'orc',
      name: 'Orco',
      text,
    });
    expect(
      speechEvents([
        event(3, content('Grr'), { kind: 'ai_gm' }),
        event(5, content('Otra'), { kind: 'companion', seatId: 's' }),
      ]),
    ).toEqual([
      { key: 'event:3', speaker: { token: 'orc' }, text: 'Grr' },
      { key: 'event:5', speaker: { token: 'orc' }, text: 'Otra' },
    ]);
  });

  it('leaves out every other kind', () => {
    expect(
      speechEvents([
        event(1, { kind: 'message', style: 'speech', text: 'x' }),
        event(2, { kind: 'narration', text: 'x', speaker: null }),
      ]),
    ).toEqual([]);
  });
});
