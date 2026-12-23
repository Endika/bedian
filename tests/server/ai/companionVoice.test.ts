import { describe, expect, test } from 'vitest';
import { ownVoice } from '../../../src/server/ai/companionVoice';

const self = { tokenId: 'token-1', characterId: 'char-1' };

describe('ownVoice', () => {
  test('gives a speech block with no speaker, a null or empty one, or the character id, the token of the companion', () => {
    expect(
      ownVoice(
        [
          { kind: 'speech', text: 'a' },
          { kind: 'speech', speakerId: null, text: 'b' },
          { kind: 'speech', speakerId: '', text: 'c' },
          { kind: 'speech', speakerId: 'char-1', text: 'd' },
        ],
        self,
      ),
    ).toStrictEqual(
      ['a', 'b', 'c', 'd'].map((text) => ({ kind: 'speech', speakerId: 'token-1', text })),
    );
  });

  test('leaves narration, odd blocks and a reply that is not a list as they are', () => {
    const raw = [{ kind: 'narration', text: 'a', speakerId: 'char-1' }, 'x', null, ['speech']];
    expect(ownVoice(raw, self)).toStrictEqual(raw);
    expect(ownVoice('hola', self)).toBe('hola');
  });
});
