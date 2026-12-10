import { expect, test } from 'vitest';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../../src/application/auth/messages';
import { characterErrorMessage } from '../../../src/application/character/messages';

test('every store error has a message in Spanish that says what happened', () => {
  expect(characterErrorMessage('not_found')).toBe(
    'Este pergamino no está en el archivo: no hemos encontrado ese personaje.',
  );
  expect(characterErrorMessage('conflict')).toBe(
    'Dos escribas han tocado el mismo pergamino: la ficha ha cambiado en otro sitio. Vuelve a abrirla y repite el cambio.',
  );
  expect(characterErrorMessage('too_many')).toBe(
    'La biblioteca está llena: has llegado al máximo de 200 personajes. Borra alguno para crear otro.',
  );
  expect(characterErrorMessage('invalid')).toBe(
    'La tinta se ha corrido: esta ficha no encaja con las reglas del perfil y no se puede guardar ni abrir.',
  );
  expect(characterErrorMessage('network')).toBe(NETWORK_MESSAGE);
  expect(characterErrorMessage('unknown')).toBe(UNKNOWN_MESSAGE);
});
