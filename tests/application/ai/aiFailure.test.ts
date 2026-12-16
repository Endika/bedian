import { afterEach, describe, expect, test, vi } from 'vitest';
import { classifyAiFailure, isMomentFailure } from '../../../src/application/ai/aiFailure';
import { aiFailureMessage } from '../../../src/application/ai/aiFailureMessages';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../../src/application/auth/messages';

const INSTEAD = { instead: 'haz otra cosa' };

describe('classifyAiFailure', () => {
  test.each([
    ['not_configured', 'not_configured'],
    ['bridge_down', 'not_configured'],
    ['unavailable', 'unavailable'],
    ['out_of_budget', 'budget'],
    ['network', 'network'],
    ['timeout', 'retry'],
    ['invalid_reply', 'retry'],
    ['invalid_draft', 'retry'],
    ['invalid_request', 'retry'],
    ['not_found', 'retry'],
    ['human_gm', 'retry'],
    ['unknown', 'retry'],
    ['something_new', 'retry'],
  ])('%s is %s', (error, kind) => {
    expect(classifyAiFailure({ error })).toBe(kind);
  });

  test('only a failure of the moment is a moment failure', () => {
    expect(isMomentFailure('timeout')).toBe(true);
    expect(isMomentFailure('unavailable')).toBe(false);
    expect(isMomentFailure('bridge_down')).toBe(false);
  });
});

describe('aiFailureMessage', () => {
  afterEach(() => vi.unstubAllEnvs());

  test('an AI that is not set up says so, and the bridge hint shows only in development', () => {
    const plain =
      'La taberna aún no tiene narrador: la IA no está activada en esta instalación. Mientras tanto, haz otra cosa.';
    const down =
      'El puente de la taberna está cortado: el puente de IA no responde. Vuelve a probar dentro de un rato.';
    expect(aiFailureMessage({ error: 'not_configured' }, INSTEAD)).toBe(plain);
    vi.stubEnv('DEV', true);
    expect(aiFailureMessage({ error: 'bridge_down' }, INSTEAD)).toBe(
      `${down} Arranca el puente con npm run gm:bridge y abre la web en http://localhost:5173.`,
    );
    expect(aiFailureMessage({ error: 'not_configured' }, INSTEAD)).toBe(plain);
    vi.stubEnv('DEV', false);
    expect(aiFailureMessage({ error: 'bridge_down' }, INSTEAD)).toBe(down);
  });

  test('an AI that cannot answer now offers the alternative', () => {
    expect(aiFailureMessage({ error: 'unavailable' }, INSTEAD)).toBe(
      'La taberna del narrador está cerrada: la IA no está disponible ahora mismo. Vuelve a probar dentro de un rato, o haz otra cosa.',
    );
  });

  test('a spent budget says when it comes back, if the server said which cap', () => {
    expect(aiFailureMessage({ error: 'out_of_budget', scope: 'daily' }, INSTEAD)).toBe(
      'El narrador se ha quedado sin monedas: hoy ya se ha gastado lo previsto para la IA. Vuelve mañana, o haz otra cosa.',
    );
    expect(aiFailureMessage({ error: 'out_of_budget', scope: 'monthly' }, INSTEAD)).toBe(
      'El narrador se ha quedado sin monedas: este mes ya se ha gastado lo previsto para la IA. Vuelve el mes que viene, o haz otra cosa.',
    );
    expect(aiFailureMessage({ error: 'out_of_budget' }, INSTEAD)).toBe(
      'El narrador se ha quedado sin monedas: ya se ha gastado lo previsto para la IA. Vuelve más tarde, o haz otra cosa.',
    );
  });

  test('a request that never arrived is the network message, and the rest the generic one', () => {
    expect(aiFailureMessage({ error: 'network' }, INSTEAD)).toBe(NETWORK_MESSAGE);
    expect(aiFailureMessage({ error: 'unknown' }, INSTEAD)).toBe(UNKNOWN_MESSAGE);
  });
});
