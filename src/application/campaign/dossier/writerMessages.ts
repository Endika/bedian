import { type AvailabilityError, isMomentFailure } from '../../ai/aiFailure';
import { aiFailureMessage } from '../../ai/aiFailureMessages';
import { UNKNOWN_MESSAGE } from '../../auth/messages';
import type { WriterFailure } from './CampaignWriter';

const FOG = 'El máster se ha perdido en la niebla: inténtalo de nuevo en un momento.';

/** What changes in the messages with the job the writer was given. */
type Job = {
  /** What to do instead, to finish a sentence that starts "vuelve más tarde, o". */
  instead: string;
  invalidRequest: string;
  notFound: string;
  invalidDraft: string;
};

const messages = (job: Job) => {
  const others: Record<Exclude<WriterFailure['error'], AvailabilityError>, string> = {
    invalid_request: job.invalidRequest,
    not_found: job.notFound,
    invalid_reply: FOG,
    timeout: 'El máster se ha quedado pensando demasiado rato: inténtalo de nuevo.',
    invalid_draft: job.invalidDraft,
    unknown: UNKNOWN_MESSAGE,
  };
  return ({ error, scope }: WriterFailure): string =>
    isMomentFailure(error)
      ? others[error]
      : aiFailureMessage({ error, scope }, { instead: job.instead });
};

/** What to tell the game master when the AI could not draft the dossier. */
export const writerErrorMessage = messages({
  instead: 'prepara tú el dosier, a mano o desde el catálogo',
  invalidRequest: 'El máster no ha entendido la petición: revísala y vuelve a probar.',
  notFound: 'Solo quien dirige la mesa puede pedirle un dosier a la IA.',
  invalidDraft: 'La IA no ha conseguido un dosier válido; prueba con otra petición.',
});

/** What to tell the game master when the AI could not draw the map of a place. */
export const mapWriterErrorMessage = messages({
  instead: 'dibuja el mapa a mano en el editor',
  invalidRequest:
    'El máster no ha entendido el lugar: revisa su nombre y su descripción y vuelve a probar.',
  notFound: 'Solo quien dirige la mesa puede pedirle un mapa a la IA.',
  invalidDraft:
    'La IA no ha conseguido un mapa válido: vuelve a probar o retoca la descripción del lugar.',
});

/** What to tell the game master when the AI could not write the people of a place. */
export const townWriterErrorMessage = messages({
  instead: 'añade tú a los vecinos',
  invalidRequest:
    'El máster no ha entendido el lugar: revisa su nombre y su descripción y vuelve a probar.',
  notFound: 'Solo quien dirige la mesa puede pedirle vecinos a la IA.',
  invalidDraft: 'La IA no ha conseguido poblar el lugar: vuelve a probar o retoca su descripción.',
});

/** The line that says the writer is working, and then, every few seconds, a flourish of its own. */
export const WORKING_MESSAGE = 'El máster está preparando la aventura…';

const WORKING_FLOURISHES: readonly string[] = [
  'Desplegando mapas y afilando los dados…',
  'Pactando con el tabernero quién sabe demasiado…',
  'Escondiendo un secreto donde nadie mire…',
  'Comprobando que las trampas, al menos, no funcionen del todo…',
];

export const FLOURISH_SECONDS = 8;

/** The flourish to show after `seconds` of work; none at first, so the screen does not chatter. */
export const flourishAt = (
  seconds: number,
  flourishes: readonly string[] = WORKING_FLOURISHES,
): string | null => {
  const step = Math.floor(seconds / FLOURISH_SECONDS);
  return step < 1 ? null : (flourishes[(step - 1) % flourishes.length] as string);
};

/** What the screen says while the writer draws the map of a place. */
export const MAP_WORKING_MESSAGE = 'El máster está dibujando el mapa…';

export const MAP_FLOURISHES: readonly string[] = [
  'Midiendo los pasillos a pasos…',
  'Engrasando las bisagras de las puertas…',
  'Colgando antorchas donde más lucen…',
  'Comprobando que haya una salida, aunque no sea la que se espera…',
];

export const MAP_WORKING_NOTE =
  'Suele tardar de 20 a 40 segundos. Si cancelas, la IA seguirá trabajando en el servidor y el gasto no se detiene: su respuesta se descarta.';

export const WORKING_NOTE =
  'Suele tardar de 30 a 60 segundos. Si cancelas, la IA seguirá trabajando en el servidor y el gasto no se detiene: su respuesta se descarta.';
