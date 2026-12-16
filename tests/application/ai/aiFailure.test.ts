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
    const plain = 'La IA no está configurada en este entorno: no se puede usar aquí.';
    const down = 'El puente de IA no responde: no se puede usar ahora.';
    expect(aiFailureMessage({ error: 'not_configured' }, INSTEAD)).toBe(plain);
    vi.stubEnv('DEV', true);
    expect(aiFailureMessage({ error: 'bridge_down' }, INSTEAD)).toBe(
      `${down} Arranca el puente con npm run gm:bridge.`,
    );
    expect(aiFailureMessage({ error: 'not_configured' }, INSTEAD)).toBe(plain);
    vi.stubEnv('DEV', false);
    expect(aiFailureMessage({ error: 'bridge_down' }, INSTEAD)).toBe(down);
  });

  test('an AI that cannot answer now offers the alternative', () => {
    expect(aiFailureMessage({ error: 'unavailable' }, INSTEAD)).toBe(
      'La IA no está disponible ahora mismo: vuelve a probar dentro de un rato, o haz otra cosa.',
    );
  });

  test('a spent budget says when it comes back, if the server said which cap', () => {
    expect(aiFailureMessage({ error: 'out_of_budget', scope: 'daily' }, INSTEAD)).toBe(
      'Hoy ya se ha gastado lo previsto para la IA: vuelve mañana, o haz otra cosa.',
    );
    expect(aiFailureMessage({ error: 'out_of_budget', scope: 'monthly' }, INSTEAD)).toBe(
      'Este mes ya se ha gastado lo previsto para la IA: vuelve el mes que viene, o haz otra cosa.',
    );
    expect(aiFailureMessage({ error: 'out_of_budget' }, INSTEAD)).toBe(
      'Se ha gastado lo previsto para la IA: vuelve más tarde, o haz otra cosa.',
    );
  });

  test('a request that never arrived is the network message, and the rest the generic one', () => {
    expect(aiFailureMessage({ error: 'network' }, INSTEAD)).toBe(NETWORK_MESSAGE);
    expect(aiFailureMessage({ error: 'unknown' }, INSTEAD)).toBe(UNKNOWN_MESSAGE);
  });
});
