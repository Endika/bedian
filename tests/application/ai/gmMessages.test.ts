import { expect, test } from 'vitest';
import type { GmError } from '../../../src/application/ai/GmGateway';
import { gmErrorMessage } from '../../../src/application/ai/gmMessages';

const ERRORS: GmError[] = [
  'invalid_request',
  'not_found',
  'out_of_budget',
  'unavailable',
  'invalid_reply',
  'timeout',
  'network',
  'unknown',
];

test('every error has its own sentence in Spanish and none shows a code', () => {
  const texts = ERRORS.map(gmErrorMessage);
  expect(new Set(texts).size).toBe(ERRORS.length);
  for (const text of texts) expect(text).toMatch(/^[A-ZÁÉÍÓÚ¡¿].*[.:!?]$/);
  for (const [index, text] of texts.entries()) expect(text).not.toContain(ERRORS[index] as string);
});

test('running out of budget says so plainly and with some humour', () => {
  expect(gmErrorMessage('out_of_budget')).toBe(
    'El narrador se ha quedado sin monedas: se ha gastado el presupuesto de la IA por hoy o por este mes. Sigue la partida a mano y vuelve más tarde, que las monedas se reponen.',
  );
});

test('not being the game master is told as such', () => {
  expect(gmErrorMessage('not_found')).toContain('máster');
});
