import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../auth/messages';
import type { WriterFailure } from './CampaignWriter';

const BUDGET = {
  daily:
    'Hoy ya se ha gastado lo previsto para la IA: vuelve mañana, o prepara el dosier a mano o desde el catálogo.',
  monthly:
    'Este mes ya se ha gastado lo previsto para la IA: vuelve el mes que viene, o prepara el dosier a mano o desde el catálogo.',
  unknown:
    'Se ha gastado lo previsto para la IA: vuelve más tarde, o prepara el dosier a mano o desde el catálogo.',
} as const;

const FOG = 'El máster se ha perdido en la niebla: inténtalo de nuevo en un momento.';

const MESSAGES: Record<Exclude<WriterFailure['error'], 'out_of_budget'>, string> = {
  invalid_request: 'El máster no ha entendido la petición: revísala y vuelve a probar.',
  not_found: 'Solo quien dirige la mesa puede pedirle un dosier a la IA.',
  unavailable: FOG,
  invalid_reply: FOG,
  timeout: 'El máster se ha quedado pensando demasiado rato: inténtalo de nuevo.',
  invalid_draft: 'La IA no ha conseguido un dosier válido; prueba con otra petición.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

/** What to tell the game master when the AI could not draft the dossier. */
export const writerErrorMessage = ({ error, scope }: WriterFailure): string =>
  error === 'out_of_budget' ? BUDGET[scope ?? 'unknown'] : MESSAGES[error];

/** The line that says the writer is working, and then, every few seconds, a flourish of its own. */
export const WORKING_MESSAGE = 'El máster está preparando la aventura…';

export const WORKING_FLOURISHES: readonly string[] = [
  'Desplegando mapas y afilando los dados…',
  'Pactando con el tabernero quién sabe demasiado…',
  'Escondiendo un secreto donde nadie mire…',
  'Comprobando que las trampas, al menos, no funcionen del todo…',
];

export const FLOURISH_SECONDS = 8;

/** The flourish to show after `seconds` of work; none at first, so the screen does not chatter. */
export const flourishAt = (seconds: number): string | null => {
  const step = Math.floor(seconds / FLOURISH_SECONDS);
  return step < 1 ? null : (WORKING_FLOURISHES[(step - 1) % WORKING_FLOURISHES.length] as string);
};

export const WORKING_NOTE =
  'Suele tardar de 30 a 60 segundos. Si cancelas, la IA seguirá trabajando en el servidor y el gasto no se detiene: su respuesta se descarta.';
