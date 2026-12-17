import { expect, test } from 'vitest';
import { NETWORK_MESSAGE } from '../../../src/application/auth/messages';
import { gameLogErrorMessage, STYLE_LABELS } from '../../../src/application/gamelog/messages';

test.each([
  'invalid_request',
  'not_member',
  'forbidden',
  'rate_limited',
  'daily_limit',
  'not_ready',
  'campaign_full',
  'unknown',
] as const)('says something of %s', (error) => {
  expect(gameLogErrorMessage(error).length).toBeGreaterThan(10);
});

test('answers a lost connection with the common message', () => {
  expect(gameLogErrorMessage('network')).toBe(NETWORK_MESSAGE);
});

test('names the three kinds of message', () => {
  expect(Object.keys(STYLE_LABELS)).toStrictEqual(['action', 'speech', 'ooc']);
});
