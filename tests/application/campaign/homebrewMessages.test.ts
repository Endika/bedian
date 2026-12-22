import { expect, test } from 'vitest';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../../src/application/auth/messages';
import { homebrewErrorMessage } from '../../../src/application/campaign/homebrewMessages';

test.each([
  ['forbidden', 'Solo quien dirige la mesa puede hacerlo.'],
  ['invalid', 'Ese personaje ya no juega en esta mesa.'],
  [
    'too_many',
    'Ya tiene demasiadas cosas por coger. Que coja o rechace alguna y vuelve a intentarlo.',
  ],
  ['invalid_invitation', UNKNOWN_MESSAGE],
  ['own_campaign', UNKNOWN_MESSAGE],
  ['network', NETWORK_MESSAGE],
  ['unknown', UNKNOWN_MESSAGE],
] as const)('says why it failed: %s', (error, message) => {
  expect(homebrewErrorMessage(error)).toBe(message);
});
