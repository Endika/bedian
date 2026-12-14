import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../auth/messages';
import type { GmError } from './GmGateway';

const MESSAGES: Record<GmError, string> = {
  invalid_request: 'El pergamino ha llegado emborronado: el narrador no ha entendido la petición.',
  not_found:
    'Solo el máster de la mesa puede dar la palabra al narrador, y esta mesa no la reconoce.',
  human_gm:
    'El narrador se queda en la barra: esta mesa la dirige una persona y la IA no interviene.',
  out_of_budget:
    'El narrador se ha quedado sin monedas: se ha gastado el presupuesto de la IA por hoy o por este mes. Sigue la partida a mano y vuelve más tarde, que las monedas se reponen.',
  unavailable: 'El narrador se ha perdido en la niebla: inténtalo de nuevo en un momento.',
  invalid_reply: 'El narrador ha farfullado algo que no tiene sentido: pídele que lo repita.',
  timeout: 'El narrador se ha quedado pensando demasiado rato: inténtalo de nuevo.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

/** What to tell the person when the narrator could not take its turn. */
export const gmErrorMessage = (error: GmError): string => MESSAGES[error];
