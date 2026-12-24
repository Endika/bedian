import { expect, test } from 'vitest';
import type { GameEvent } from '../../../src/application/gamelog/GameEvent';
import { sessionClosed } from '../../../src/application/table/sessionClosed';

const line = (content: GameEvent['content']) => ({ content });
const start = line({ kind: 'session', step: 'start', number: 1 });
const end = line({ kind: 'session', step: 'end', number: 1 });
const fightOver = line({ kind: 'combat', step: 'end' } as GameEvent['content']);

test('a session is closed when its end is the last thing the chat says of the sessions', () => {
  expect(sessionClosed([start, end, fightOver])).toBe(true);
  expect(sessionClosed([start, end, start])).toBe(false);
  expect(sessionClosed([fightOver])).toBe(false);
});
