import { expect, test } from 'vitest';
import {
  cannotCompleteMessage,
  completionMessage,
} from '../../../../src/application/campaign/dossier/completionMessages';

test.each([
  [
    5,
    3,
    0,
    'La IA ha rellenado 5 huecos y ha añadido 3 elementos: revísalo y guarda cuando quieras.',
  ],
  [1, 0, 0, 'La IA ha rellenado 1 hueco: revísalo y guarda cuando quieras.'],
  [
    0,
    1,
    1,
    'La IA ha añadido 1 elemento: revísalo y guarda cuando quieras. No cabía 1 elemento más.',
  ],
  [0, 0, 2, 'La IA no ha encontrado nada que añadir. No cabían 2 elementos más.'],
  [0, 0, 0, 'La IA no ha encontrado nada que añadir.'],
])('says what it did: %i filled, %i added, %i left out', (filled, added, left, message) => {
  expect(completionMessage({ filled, added, left })).toBe(message);
});

test('says what to fix before it is asked', () => {
  expect(cannotCompleteMessage({ path: 'title', reason: 'too_long' })).toBe(
    'Corrige esto antes de pedírselo a la IA: Este texto no cabe: como mucho 80 caracteres.',
  );
});
