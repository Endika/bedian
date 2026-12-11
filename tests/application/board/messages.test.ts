import { expect, test } from 'vitest';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../../src/application/auth/messages';
import { mapErrorMessage } from '../../../src/application/board/messages';

test('every store error has a message in Spanish that says what happened', () => {
  expect(mapErrorMessage('not_found')).toBe(
    'Este mapa no está en el archivo: no hemos encontrado ese plano.',
  );
  expect(mapErrorMessage('conflict')).toBe(
    'Dos manos han trazado el mismo plano a la vez: el mapa ha cambiado en otro sitio. Vuelve a abrirlo y repite el cambio.',
  );
  expect(mapErrorMessage('too_many')).toBe(
    'La mapoteca está llena: has llegado al máximo de 100 mapas. Borra alguno para crear otro.',
  );
  expect(mapErrorMessage('invalid')).toBe(
    'El trazo se ha torcido: este mapa no encaja con las reglas del tablero y no se puede guardar ni abrir.',
  );
  expect(mapErrorMessage('network')).toBe(NETWORK_MESSAGE);
  expect(mapErrorMessage('unknown')).toBe(UNKNOWN_MESSAGE);
});
