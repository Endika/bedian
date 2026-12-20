import { expect, test } from 'vitest';
import type { GmError } from '../../../src/application/ai/GmGateway';
import { gmErrorMessage } from '../../../src/application/ai/gmMessages';

const ERRORS: GmError[] = [
  'invalid_request',
  'not_found',
  'human_gm',
  'already_begun',
  'out_of_budget',
  'unavailable',
  'invalid_reply',
  'timeout',
  'not_configured',
  'bridge_down',
  'network',
  'unknown',
];

test('every error has its own sentence in Spanish and none shows a code', () => {
  const texts = ERRORS.map((error) => gmErrorMessage(error));
  expect(new Set(texts).size).toBe(ERRORS.length);
  for (const text of texts) expect(text).toMatch(/^[A-ZÁÉÍÓÚ¡¿].*[.:!?]$/);
  for (const [index, text] of texts.entries()) expect(text).not.toContain(ERRORS[index] as string);
});

test('running out of budget says so plainly and offers to go on by hand', () => {
  expect(gmErrorMessage('out_of_budget')).toBe(
    'El narrador se ha quedado sin monedas: ya se ha gastado lo previsto para la IA. Vuelve más tarde, o sigue la partida a mano.',
  );
});

test('a spent budget says when it comes back, if the server said which cap', () => {
  expect(gmErrorMessage('out_of_budget', 'daily')).toMatch(/Vuelve mañana/);
  expect(gmErrorMessage('out_of_budget', 'monthly')).toMatch(/Vuelve el mes que viene/);
});

test('an AI that cannot answer now is told apart from a failure of the moment', () => {
  expect(gmErrorMessage('unavailable')).toBe(
    'La taberna del narrador está cerrada: la IA no está disponible ahora mismo. Vuelve a probar dentro de un rato, o sigue la partida a mano.',
  );
  expect(gmErrorMessage('unknown')).toMatch(/dragón/);
});

test('not being the game master is told as such', () => {
  expect(gmErrorMessage('not_found')).toContain('máster');
});

test('a table run by a person says the AI game master steps aside', () => {
  expect(gmErrorMessage('human_gm')).toBe(
    'El narrador se queda en la barra: esta mesa la dirige una persona y la IA no interviene.',
  );
});

test('a story that has begun is told so, in its own words', () => {
  expect(gmErrorMessage('already_begun')).toBe(
    'La historia ya ha empezado: el narrador no tiene que abrirla de nuevo.',
  );
});
