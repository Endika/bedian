import { expect, test } from 'vitest';
import { accountErrorMessage } from '../../../src/application/account/messages';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../../src/application/auth/messages';

test('account errors reuse the generic Spanish messages', () => {
  expect(accountErrorMessage('network')).toBe(NETWORK_MESSAGE);
  expect(accountErrorMessage('unknown')).toBe(UNKNOWN_MESSAGE);
});
