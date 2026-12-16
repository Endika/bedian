import { describe, expect, test } from 'vitest';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../../../src/application/auth/messages';
import type { WriterError } from '../../../../src/application/campaign/dossier/CampaignWriter';
import {
  FLOURISH_SECONDS,
  flourishAt,
  MAP_FLOURISHES,
  mapWriterErrorMessage,
  WORKING_FLOURISHES,
  writerErrorMessage,
} from '../../../../src/application/campaign/dossier/writerMessages';

const FOG = 'El máster se ha perdido en la niebla: inténtalo de nuevo en un momento.';

describe('writerErrorMessage', () => {
  test.each([
    [
      'daily',
      'El narrador se ha quedado sin monedas: hoy ya se ha gastado lo previsto para la IA. Vuelve mañana, o prepara tú el dosier, a mano o desde el catálogo.',
    ],
    [
      'monthly',
      'El narrador se ha quedado sin monedas: este mes ya se ha gastado lo previsto para la IA. Vuelve el mes que viene, o prepara tú el dosier, a mano o desde el catálogo.',
    ],
    [
      undefined,
      'El narrador se ha quedado sin monedas: ya se ha gastado lo previsto para la IA. Vuelve más tarde, o prepara tú el dosier, a mano o desde el catálogo.',
    ],
  ] as const)('out of budget, cap %s', (scope, message) => {
    expect(
      writerErrorMessage({ ok: false, error: 'out_of_budget', ...(scope ? { scope } : {}) }),
    ).toBe(message);
  });

  test.each<[WriterError, string]>([
    ['invalid_request', 'El máster no ha entendido la petición: revísala y vuelve a probar.'],
    ['not_found', 'Solo quien dirige la mesa puede pedirle un dosier a la IA.'],
    [
      'unavailable',
      'La taberna del narrador está cerrada: la IA no está disponible ahora mismo. Vuelve a probar dentro de un rato, o prepara tú el dosier, a mano o desde el catálogo.',
    ],
    [
      'not_configured',
      'La taberna aún no tiene narrador: la IA no está activada en esta instalación. Mientras tanto, prepara tú el dosier, a mano o desde el catálogo.',
    ],
    ['invalid_reply', FOG],
    ['timeout', 'El máster se ha quedado pensando demasiado rato: inténtalo de nuevo.'],
    ['invalid_draft', 'La IA no ha conseguido un dosier válido; prueba con otra petición.'],
    ['network', NETWORK_MESSAGE],
    ['unknown', UNKNOWN_MESSAGE],
  ])('%s', (error, message) => {
    expect(writerErrorMessage({ ok: false, error })).toBe(message);
  });
});

describe('mapWriterErrorMessage', () => {
  test.each([
    [
      'daily',
      'El narrador se ha quedado sin monedas: hoy ya se ha gastado lo previsto para la IA. Vuelve mañana, o dibuja el mapa a mano en el editor.',
    ],
    [
      'monthly',
      'El narrador se ha quedado sin monedas: este mes ya se ha gastado lo previsto para la IA. Vuelve el mes que viene, o dibuja el mapa a mano en el editor.',
    ],
    [
      undefined,
      'El narrador se ha quedado sin monedas: ya se ha gastado lo previsto para la IA. Vuelve más tarde, o dibuja el mapa a mano en el editor.',
    ],
  ] as const)('out of budget, cap %s', (scope, message) => {
    expect(
      mapWriterErrorMessage({ ok: false, error: 'out_of_budget', ...(scope ? { scope } : {}) }),
    ).toBe(message);
  });

  test.each<[WriterError, string]>([
    [
      'invalid_request',
      'El máster no ha entendido el lugar: revisa su nombre y su descripción y vuelve a probar.',
    ],
    ['not_found', 'Solo quien dirige la mesa puede pedirle un mapa a la IA.'],
    [
      'unavailable',
      'La taberna del narrador está cerrada: la IA no está disponible ahora mismo. Vuelve a probar dentro de un rato, o dibuja el mapa a mano en el editor.',
    ],
    ['invalid_reply', FOG],
    ['timeout', 'El máster se ha quedado pensando demasiado rato: inténtalo de nuevo.'],
    [
      'invalid_draft',
      'La IA no ha conseguido un mapa válido: vuelve a probar o retoca la descripción del lugar.',
    ],
    ['network', NETWORK_MESSAGE],
    ['unknown', UNKNOWN_MESSAGE],
  ])('%s', (error, message) => {
    expect(mapWriterErrorMessage({ ok: false, error })).toBe(message);
  });
});

describe('flourishAt', () => {
  test('says nothing before the first interval', () => {
    expect(flourishAt(0)).toBeNull();
    expect(flourishAt(FLOURISH_SECONDS - 1)).toBeNull();
  });

  test('changes every interval and goes round', () => {
    expect(flourishAt(FLOURISH_SECONDS)).toBe(WORKING_FLOURISHES[0]);
    expect(flourishAt(2 * FLOURISH_SECONDS)).toBe(WORKING_FLOURISHES[1]);
    expect(flourishAt(2 * FLOURISH_SECONDS - 1)).toBe(WORKING_FLOURISHES[0]);
    expect(flourishAt(WORKING_FLOURISHES.length * FLOURISH_SECONDS)).toBe(
      WORKING_FLOURISHES[WORKING_FLOURISHES.length - 1],
    );
    expect(flourishAt((WORKING_FLOURISHES.length + 1) * FLOURISH_SECONDS)).toBe(
      WORKING_FLOURISHES[0],
    );
  });
});

describe('flourishAt with the flourishes of a map', () => {
  test('goes through the ones it is given, and round', () => {
    expect(flourishAt(FLOURISH_SECONDS - 1, MAP_FLOURISHES)).toBeNull();
    expect(flourishAt(FLOURISH_SECONDS, MAP_FLOURISHES)).toBe(MAP_FLOURISHES[0]);
    expect(flourishAt((MAP_FLOURISHES.length + 1) * FLOURISH_SECONDS, MAP_FLOURISHES)).toBe(
      MAP_FLOURISHES[0],
    );
  });
});
