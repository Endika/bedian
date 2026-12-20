import { UNKNOWN_MESSAGE } from '../auth/messages';
import { type AvailabilityError, isMomentFailure } from './aiFailure';
import { aiFailureMessage } from './aiFailureMessages';
import type { GmError } from './GmGateway';
import type { BudgetScope } from './TextModel';

const MOMENT: Record<Exclude<GmError, AvailabilityError>, string> = {
  invalid_request: 'El pergamino ha llegado emborronado: el narrador no ha entendido la petición.',
  not_found:
    'Solo el máster de la mesa puede dar la palabra al narrador, y esta mesa no la reconoce.',
  human_gm:
    'El narrador se queda en la barra: esta mesa la dirige una persona y la IA no interviene.',
  already_begun: 'La historia ya ha empezado: el narrador no tiene que abrirla de nuevo.',
  invalid_reply: 'El narrador ha farfullado algo que no tiene sentido: pídele que lo repita.',
  timeout: 'El narrador se ha quedado pensando demasiado rato: inténtalo de nuevo.',
  unknown: UNKNOWN_MESSAGE,
};

/** What to tell the person when the narrator could not take its turn. */
export const gmErrorMessage = (error: GmError, scope?: BudgetScope): string =>
  isMomentFailure(error)
    ? MOMENT[error]
    : aiFailureMessage({ error, scope }, { instead: 'sigue la partida a mano' });
