import type { GmError } from '../../ai/GmGateway';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../auth/messages';
import type { SeatError } from '../CampaignSeats';
import type { WriterFailure } from '../dossier/CampaignWriter';

const BUDGET = {
  daily:
    'Hoy ya se ha gastado lo previsto para la IA: vuelve mañana, o sigue la partida sin compañeros.',
  monthly:
    'Este mes ya se ha gastado lo previsto para la IA: vuelve el mes que viene, o sigue la partida sin compañeros.',
  unknown:
    'Se ha gastado lo previsto para la IA: vuelve más tarde, o sigue la partida sin compañeros.',
} as const;

const FOG = 'El máster se ha perdido en la niebla: inténtalo de nuevo en un momento.';

const DRAFT: Record<Exclude<WriterFailure['error'], 'out_of_budget'>, string> = {
  invalid_request: 'El máster no ha entendido la idea: revísala y vuelve a probar.',
  not_found: 'Solo quien dirige la mesa puede pedir compañeros a la IA.',
  unavailable: FOG,
  invalid_reply: FOG,
  timeout: 'El máster se ha quedado pensando demasiado rato: inténtalo de nuevo.',
  invalid_draft: 'La IA no ha conseguido una ficha válida; prueba con otra idea.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

/** What to tell the game master when the AI could not draft the companion. */
export const companionDraftMessage = ({ error, scope }: WriterFailure): string =>
  error === 'out_of_budget' ? BUDGET[scope ?? 'unknown'] : DRAFT[error];

const SAVE: Record<SeatError, string> = {
  forbidden: 'Solo quien dirige la mesa puede dar un compañero a la mesa.',
  invalid: 'No se ha podido guardar esa ficha: pide otra idea al máster.',
  too_many: 'La mesa ya está completa: no caben más compañeros.',
  invalid_invitation: UNKNOWN_MESSAGE,
  own_campaign: UNKNOWN_MESSAGE,
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

/** What to tell the game master when the accepted companion could not be saved. */
export const companionSaveMessage = (error: SeatError): string => SAVE[error];

const TURN: Record<Exclude<GmError, 'not_found'>, string> = {
  invalid_request: 'El turno de este compañero no se ha entendido: vuelve a darle la palabra.',
  human_gm: 'Esta mesa la dirige una persona: los compañeros de la IA se quedan quietos.',
  out_of_budget: BUDGET.unknown,
  unavailable: FOG,
  invalid_reply: FOG,
  timeout: 'El compañero se ha quedado pensando demasiado rato: inténtalo de nuevo.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

/** What to tell the game master when a companion could not take its turn. */
export const companionTurnMessage = (error: GmError, name: string): string =>
  error === 'not_found' ? `Coloca a ${name} en el tablero para que pueda actuar.` : TURN[error];

export const WORKING_MESSAGE = 'El máster está dando vida al compañero…';
export const WORKING_NOTE =
  'Suele tardar de 20 a 40 segundos. Si cancelas, la IA seguirá trabajando en el servidor y el gasto no se detiene: su respuesta se descarta.';
export const CANCELLED_MESSAGE =
  'Has cancelado la espera. La IA puede seguir trabajando en el servidor, y su respuesta se descarta.';

export const LOAD_FAILED_MESSAGE =
  'Los cuervos mensajeros no han traído los datos de los compañeros. Recarga la página para intentarlo de nuevo.';
