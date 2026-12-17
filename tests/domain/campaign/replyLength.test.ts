import { expect, test } from 'vitest';
import { DEFAULT_REPLY_LENGTH, REPLY_LENGTHS } from '../../../src/domain/campaign/replyLength';

test('the lengths go from the shortest to the longest, and brief is the default', () => {
  expect(REPLY_LENGTHS).toStrictEqual(['breve', 'normal', 'detallado']);
  expect(DEFAULT_REPLY_LENGTH).toBe('breve');
});
