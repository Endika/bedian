import { describe, expect, test } from 'vitest';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../../../src/application/auth/messages';
import type { WriterError } from '../../../../src/application/campaign/dossier/CampaignWriter';
import {
  FLOURISH_SECONDS,
  flourishAt,
  WORKING_FLOURISHES,
  writerErrorMessage,
} from '../../../../src/application/campaign/dossier/writerMessages';

const FOG = 'El máster se ha perdido en la niebla: inténtalo de nuevo en un momento.';

describe('writerErrorMessage', () => {
  test.each([
    [
      'daily',
      'Hoy ya se ha gastado lo previsto para la IA: vuelve mañana, o prepara el dosier a mano o desde el catálogo.',
    ],
    [
      'monthly',
      'Este mes ya se ha gastado lo previsto para la IA: vuelve el mes que viene, o prepara el dosier a mano o desde el catálogo.',
    ],
    [
      undefined,
      'Se ha gastado lo previsto para la IA: vuelve más tarde, o prepara el dosier a mano o desde el catálogo.',
    ],
  ] as const)('out of budget, cap %s', (scope, message) => {
    expect(
      writerErrorMessage({ ok: false, error: 'out_of_budget', ...(scope ? { scope } : {}) }),
    ).toBe(message);
  });

  test.each<[WriterError, string]>([
    ['invalid_request', 'El máster no ha entendido la petición: revísala y vuelve a probar.'],
    ['not_found', 'Solo quien dirige la mesa puede pedirle un dosier a la IA.'],
    ['unavailable', FOG],
    ['invalid_reply', FOG],
    ['timeout', 'El máster se ha quedado pensando demasiado rato: inténtalo de nuevo.'],
    ['invalid_draft', 'La IA no ha conseguido un dosier válido; prueba con otra petición.'],
    ['network', NETWORK_MESSAGE],
    ['unknown', UNKNOWN_MESSAGE],
  ])('%s', (error, message) => {
    expect(writerErrorMessage({ ok: false, error })).toBe(message);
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
