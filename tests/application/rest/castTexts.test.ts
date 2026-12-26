import { expect, test } from 'vitest';
import { castErrorMessage, castText } from '../../../src/application/rest/castTexts';
import { restErrorMessage } from '../../../src/application/rest/restTexts';

test('says what was cast, or why it was not', () => {
  expect(castText('Telaraña')).toBe('Has lanzado Telaraña.');
  expect(castErrorMessage('no_slots_left')).toBe('No quedan espacios de ese nivel.');
  expect(castErrorMessage('forbidden')).not.toBe(restErrorMessage('forbidden'));
  expect(castErrorMessage('network')).toBe(restErrorMessage('network'));
});
