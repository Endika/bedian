import { expect, test } from 'vitest';
import { NETWORK_MESSAGE } from '../../../src/application/auth/messages';
import type { DiceError } from '../../../src/application/dice/DiceGateway';
import { diceErrorMessage } from '../../../src/application/dice/messages';

const FALLEN =
  'Los dados se han caído debajo de la mesa: no se ha podido tirar. Inténtalo de nuevo.';

test('every error has its message, and the odd ones share the fallen dice', () => {
  const errors: DiceError[] = [
    'invalid_request',
    'invalid_spec',
    'not_member',
    'conflict',
    'rate_limited',
    'campaign_full',
    'network',
    'unknown',
  ];
  const messages = Object.fromEntries(errors.map((error) => [error, diceErrorMessage(error)]));
  expect(messages).toStrictEqual({
    invalid_request: FALLEN,
    invalid_spec:
      'Esos dados no existen ni en la taberna más rara: revisa la notación (por ejemplo, 2d6+3).',
    not_member: 'Esta mesa no es tuya: no participas en esta campaña.',
    conflict: FALLEN,
    rate_limited:
      'Has agitado el cubilete demasiado deprisa: espera un momento antes de volver a tirar.',
    campaign_full:
      'El registro de la mesa está hasta los topes: esta campaña no admite más tiradas.',
    network: NETWORK_MESSAGE,
    unknown: FALLEN,
  });
});
