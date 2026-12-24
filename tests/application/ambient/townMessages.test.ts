import { expect, test } from 'vitest';
import {
  TOWN_NEEDS_NAMES_MESSAGE,
  TOWN_NEEDS_PLACE_MESSAGE,
  TOWN_SAVED_MESSAGE,
  TOWN_WORKING_MESSAGE,
  townErrorMessage,
  townWrittenMessage,
} from '../../../src/application/ambient/townMessages';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../../src/application/auth/messages';
import { MAREA, TOWN } from '../../domain/ambient/townFixtures';

test('says why the people of a place could not be read or saved', () => {
  expect(townErrorMessage('forbidden')).toBe(
    'Solo quien dirige la mesa puede ver y cambiar los vecinos.',
  );
  expect(townErrorMessage('invalid')).toContain('No caben más vecinos');
  expect(townErrorMessage('not_ready')).toContain('todavía no están listos');
  expect(townErrorMessage('network')).toBe(NETWORK_MESSAGE);
  expect(townErrorMessage('unknown')).toBe(UNKNOWN_MESSAGE);
});

test('tells how it goes and what is missing', () => {
  expect(TOWN_NEEDS_NAMES_MESSAGE).toBe('Cada vecino necesita un nombre.');
  expect(TOWN_NEEDS_PLACE_MESSAGE).toContain('Escribe antes el nombre');
  expect(TOWN_SAVED_MESSAGE).toBe('Vecinos guardados.');
  expect(TOWN_WORKING_MESSAGE).toContain('está poblando el lugar');
});

test('counts the people and the talks the AI wrote', () => {
  expect(townWrittenMessage(TOWN)).toBe(
    'El lugar ya tiene 2 vecinos y 1 charla. Puedes cambiar lo que quieras.',
  );
  expect(townWrittenMessage({ people: [MAREA], talks: [] })).toBe(
    'El lugar ya tiene 1 vecino y 0 charlas. Puedes cambiar lo que quieras.',
  );
});
