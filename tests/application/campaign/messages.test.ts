import { expect, test } from 'vitest';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../../src/application/auth/messages';
import {
  campaignErrorMessage,
  campaignLoadMessage,
  campaignTitleMessage,
} from '../../../src/application/campaign/messages';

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

test('the title problems have their own message', () => {
  expect(campaignTitleMessage('empty')).toBe(
    'Una campaña sin nombre es un pergamino en blanco: ponle un título.',
  );
  expect(campaignTitleMessage('too_long')).toBe(
    'El título no cabe en la portada: como mucho 80 caracteres.',
  );
});

test('reading a campaign the person has no seat at says it is not on their shelf', () => {
  expect(campaignLoadMessage('forbidden')).toBe(
    'Esta campaña no está en tu estantería: no existe o no te sientas a su mesa.',
  );
  expect(campaignLoadMessage('network')).toBe(NETWORK_MESSAGE);
  expect(campaignLoadMessage('too_many')).toBe(campaignErrorMessage('too_many'));
});
