import { expect, test } from 'vitest';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../../src/application/auth/messages';
import { campaignErrorMessage } from '../../../src/application/campaign/messages';

test('every store error has a message in Spanish that says what happened', () => {
  expect(campaignErrorMessage('too_many')).toBe(
    'La estantería de campañas está llena: has llegado al máximo de 20. Pide ayuda al gremio de escribas si necesitas hueco para otra.',
  );
  expect(campaignErrorMessage('invalid')).toBe(
    'El mapa de la mesa está emborronado: el perfil de reglas no es válido y no se puede abrir la campaña.',
  );
  expect(campaignErrorMessage('forbidden')).toBe(
    'Esa decisión es del máster: solo quien dirige la mesa puede cambiar sus ajustes.',
  );
  expect(campaignErrorMessage('network')).toBe(NETWORK_MESSAGE);
  expect(campaignErrorMessage('unknown')).toBe(UNKNOWN_MESSAGE);
});
