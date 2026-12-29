import { expect, test } from 'vitest';
import { lostText } from '../../../src/application/gamelog/lostText';

const AGAIN = 'Lo que haya cambiado sigue ahí: escribidlo otra vez.';

test.each([
  [
    { reason: 'timeout', doing: 'fighting' },
    `El máster estaba llevando el combate y se le ha acabado el tiempo. ${AGAIN}`,
  ],
  [
    { reason: 'unavailable', doing: 'moving' },
    `El máster estaba moviendo las fichas y ha dejado de responder. ${AGAIN}`,
  ],
  [
    { reason: 'invalid_reply' },
    `El máster estaba leyendo la escena y se ha hecho un lío. ${AGAIN}`,
  ],
  [
    { reason: 'out_of_budget', doing: 'moving' },
    'El máster no ha podido contestar: no queda IA que gastar por ahora.',
  ],
] as const)('%j', (lost, text) => {
  expect(lostText(lost)).toBe(text);
});
