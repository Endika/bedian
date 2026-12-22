import { expect, test } from 'vitest';
import type { EventContent } from '../../../src/application/gamelog/GameEvent';
import { storyBegun } from '../../../src/application/gamelog/storyBegun';

const begun = (...contents: EventContent[]) =>
  storyBegun(
    contents.map((content, index) => ({
      seq: index + 1,
      actor: { kind: 'ai_gm' },
      visibility: 'all',
      createdAt: '2027-01-01T00:00:00Z',
      content,
    })),
  );
const aside: EventContent = { kind: 'message', style: 'ooc', text: '¿Empezamos?' };

test.each<EventContent>([
  { kind: 'narration', text: 'La cripta huele a tierra.', speaker: null },
  { kind: 'speech', tokenId: 't1', name: 'Orco', text: 'Grr' },
  { kind: 'message', style: 'action', text: 'Abro la puerta' },
  { kind: 'message', style: 'speech', text: '¿Quién va?' },
])('the story has begun with %j, whatever else was said', (content) => {
  expect(begun(aside, content)).toBe(true);
});

test('talking out of character or starting a session does not begin it', () => {
  expect(begun()).toBe(false);
  expect(begun(aside, { kind: 'session', step: 'start', number: 1 })).toBe(false);
});
