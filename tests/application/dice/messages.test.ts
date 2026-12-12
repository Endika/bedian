import { expect, test } from 'vitest';
import { NETWORK_MESSAGE } from '../../../src/application/auth/messages';
import type { DiceError } from '../../../src/application/dice/DiceGateway';
import {
  diceErrorMessage,
  faceOutOfRangeMessage,
  MISSING_FACE_MESSAGE,
} from '../../../src/application/dice/messages';

const FALLEN =
  'Los dados se han caído debajo de la mesa: no se ha podido tirar. Inténtalo de nuevo.';

test('every error has its message, and the odd ones share the fallen dice', () => {
  const errors: DiceError[] = [
    'invalid_request',
    'invalid_spec',
    'physical_disabled',
    'wrong_dice_count',
    'face_out_of_range',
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
    physical_disabled: 'En esta mesa solo cuentan los dados del servidor.',
    wrong_dice_count:
      'Cuenta mal anotada: apunta una cara por cada dado de la notación, ni uno más ni uno menos.',
    face_out_of_range:
      'Este dado no tiene esa cara: cada dado va del 1 a su número de caras (un d6, del 1 al 6).',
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

test('the face of a die that does not have it names the die and its range', () => {
  expect(faceOutOfRangeMessage(6)).toBe('Este dado no tiene esa cara: un d6 va del 1 al 6.');
  expect(faceOutOfRangeMessage(100)).toBe('Este dado no tiene esa cara: un d100 va del 1 al 100.');
  expect(MISSING_FACE_MESSAGE).toBe('Anota lo que ha salido en este dado: un número entero.');
});
