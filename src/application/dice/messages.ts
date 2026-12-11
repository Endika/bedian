import { NETWORK_MESSAGE } from '../auth/messages';
import type { DiceError } from './DiceGateway';

const FALLEN =
  'Los dados se han caído debajo de la mesa: no se ha podido tirar. Inténtalo de nuevo.';

const MESSAGES: Record<DiceError, string> = {
  invalid_request: FALLEN,
  invalid_spec:
    'Esos dados no existen ni en la taberna más rara: revisa la notación (por ejemplo, 2d6+3).',
  physical_disabled: 'En esta mesa solo cuentan los dados del servidor.',
  wrong_dice_count:
    'Cuenta mal anotada: apunta una cara por cada dado de la notación, ni uno más ni uno menos.',
  face_out_of_range:
    'Este dado no tiene esa cara: cada dado va del 1 a su número de caras (un d6, del 1 al 6).',
  not_member: 'Esta mesa no es tuya: no participas en esta campaña.',
  forbidden:
    'Ese secreto no es tuyo: solo el máster puede guardar y mostrar las tiradas ocultas del máster.',
  conflict: FALLEN,
  rate_limited:
    'Has agitado el cubilete demasiado deprisa: espera un momento antes de volver a tirar.',
  campaign_full: 'El registro de la mesa está hasta los topes: esta campaña no admite más tiradas.',
  network: NETWORK_MESSAGE,
  unknown: FALLEN,
};

export function diceErrorMessage(error: DiceError): string {
  return MESSAGES[error];
}

/** What the tray says of a face typed for a die that does not have it. */
export function faceOutOfRangeMessage(sides: number): string {
  return `Este dado no tiene esa cara: un d${sides} va del 1 al ${sides}.`;
}

export const MISSING_FACE_MESSAGE = 'Anota lo que ha salido en este dado: un número entero.';
