import { NETWORK_MESSAGE } from '../auth/messages';
import type { DiceError } from './DiceGateway';

const FALLEN =
  'Los dados se han caído debajo de la mesa: no se ha podido tirar. Inténtalo de nuevo.';

const MESSAGES: Record<DiceError, string> = {
  invalid_request: FALLEN,
  invalid_spec:
    'Esos dados no existen ni en la taberna más rara: revisa la notación (por ejemplo, 2d6+3).',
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
