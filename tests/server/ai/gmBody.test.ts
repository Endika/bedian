import { expect, test } from 'vitest';
import { MAX_INPUT_LENGTH, parseGmBody } from '../../../src/server/ai/gmBody';
import { slipsThrough } from '../slipsThrough';

const ID = 'A0000000-0000-4000-8000-000000000001';
const ids = { campaignId: ID, boardId: ID };
const read = { campaignId: ID.toLowerCase(), boardId: ID.toLowerCase() };

test('a turn of the game master says the board and, maybe, what prompted it', () => {
  for (const none of [{}, { input: null }]) {
    expect(parseGmBody({ ...ids, ...none, role: 'gm' })).toStrictEqual({ ...read, input: null });
  }
  expect(parseGmBody({ ...ids, input: ' Abro la puerta. ' })?.input).toBe('Abro la puerta.');
  expect(parseGmBody({ ...ids, input: '🐸'.repeat(MAX_INPUT_LENGTH) })).not.toBeNull();
  expect(
    slipsThrough(parseGmBody, ids, {
      campaignId: ['x'],
      boardId: ['x', undefined],
      input: [' ', 5, 'a'.repeat(MAX_INPUT_LENGTH + 1)],
    }),
  ).toStrictEqual([]);
});
