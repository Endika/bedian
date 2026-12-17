import { NETWORK_MESSAGE } from '../auth/messages';
import type { GameLogError } from './GameLogGateway';

const MESSAGES: Record<GameLogError, string> = {
  invalid_request:
    'Ese mensaje no se puede enviar: revisa que no esté vacío ni pase de 2000 letras.',
  not_member: 'Esta mesa no es tuya: no participas en esta campaña.',
  forbidden: 'No tienes permiso para escribir en esta mesa.',
  rate_limited: 'Hablas más deprisa que un bardo con prisa: espera un momento antes de escribir.',
  daily_limit:
    'Has escrito muchísimo hoy: el registro de la mesa guarda mil mensajes al día por persona. Sigue mañana.',
  not_ready:
    'El registro de la mesa aún no está disponible: vuelve a intentarlo dentro de un rato.',
  campaign_full:
    'El registro de la mesa está hasta los topes: esta campaña no admite más mensajes.',
  network: NETWORK_MESSAGE,
  unknown: 'El mensaje se ha perdido en el camino: inténtalo de nuevo.',
};

export function gameLogErrorMessage(error: GameLogError): string {
  return MESSAGES[error];
}

export const STYLE_LABELS = {
  action: 'Mi personaje hace…',
  speech: 'Mi personaje dice…',
  ooc: 'Comentario fuera de personaje',
} as const;
