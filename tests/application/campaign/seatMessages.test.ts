import { expect, test } from 'vitest';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../../src/application/auth/messages';
import type { SeatError } from '../../../src/application/campaign/CampaignSeats';
import {
  FULL_TABLE_MESSAGE,
  fallenMessage,
  healedMessage,
  MISSING_INVITE_MESSAGE,
  pickedMessage,
  seatErrorMessage,
} from '../../../src/application/campaign/seatMessages';

test('every error has its own message', () => {
  const errors: SeatError[] = [
    'forbidden',
    'invalid',
    'too_many',
    'invalid_invitation',
    'own_campaign',
    'network',
    'unknown',
  ];
  const said = errors.map(seatErrorMessage);
  expect(new Set(said).size).toBe(errors.length);
  expect(seatErrorMessage('network')).toBe(NETWORK_MESSAGE);
  expect(seatErrorMessage('unknown')).toBe(UNKNOWN_MESSAGE);
  expect(seatErrorMessage('invalid_invitation')).toBe(
    'Este pergamino ha caducado o ya se usó: pide otra invitación a quien dirige la mesa.',
  );
  expect(seatErrorMessage('own_campaign')).toBe(
    'Eres el máster de esta campaña: tu plaza se gestiona desde Plazas, no con una invitación.',
  );
  expect(seatErrorMessage('too_many')).toContain('8');
  expect(seatErrorMessage('forbidden')).toMatch(/quien dirige la mesa/);
  expect(seatErrorMessage('invalid')).toMatch(/Recarga/);
});

test('the other messages say what is wrong and what to do', () => {
  expect(MISSING_INVITE_MESSAGE).toMatch(/incompleto/);
  expect(FULL_TABLE_MESSAGE).toMatch(/8 plazas/);
});

test('says which character now plays the seat', () => {
  expect(pickedMessage('Aldara')).toBe('Aldara ya juega en tu plaza.');
});

test('who arrives with no hit points, and who gets them back, is told by name', () => {
  expect(fallenMessage('Palmira')).toBe('Palmira llega con 0 puntos de golpe.');
  expect(healedMessage('Palmira')).toBe('Palmira recupera todos sus puntos de golpe.');
});
