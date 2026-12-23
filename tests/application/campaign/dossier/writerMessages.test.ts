import { describe, expect, test } from 'vitest';
import { UNKNOWN_MESSAGE } from '../../../../src/application/auth/messages';
import type { WriterError } from '../../../../src/application/campaign/dossier/CampaignWriter';
import {
  FLOURISH_SECONDS,
  flourishAt,
  MAP_FLOURISHES,
  mapWriterErrorMessage,
  writerErrorMessage,
} from '../../../../src/application/campaign/dossier/writerMessages';

const FOG = 'El máster se ha perdido en la niebla: inténtalo de nuevo en un momento.';

describe('writerErrorMessage', () => {
  test.each([
    [
      'daily',
      'El narrador se ha quedado sin monedas: hoy ya se ha gastado lo previsto para la IA. Vuelve mañana, o prepara tú el dosier, a mano o desde el catálogo.',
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
      'not_configured',
      'La taberna aún no tiene narrador: la IA no está activada en esta instalación. Mientras tanto, prepara tú el dosier, a mano o desde el catálogo.',
    ],
    ['invalid_reply', FOG],
    ['timeout', 'El máster se ha quedado pensando demasiado rato: inténtalo de nuevo.'],
    ['invalid_draft', 'La IA no ha conseguido un dosier válido; prueba con otra petición.'],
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
    ['invalid_reply', FOG],
    ['timeout', 'El máster se ha quedado pensando demasiado rato: inténtalo de nuevo.'],
    [
      'invalid_draft',
      'La IA no ha conseguido un mapa válido: vuelve a probar o retoca la descripción del lugar.',
    ],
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
