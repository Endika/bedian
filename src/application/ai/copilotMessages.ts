import type { CopilotError } from './CopilotGateway';
import { gmErrorMessage } from './gmMessages';

/** The narrator is not waiting for a gm's word, but for the proposal on the table. */
const GONE = 'Esa propuesta ya no está pendiente: otra persona la ha aprobado o descartado.';

/** What to tell the gm when a proposal could not be approved or thrown away. */
export const decisionErrorMessage = (error: CopilotError): string =>
  error === 'not_found' || error === 'invalid_request' ? GONE : gmErrorMessage(error);

/** What to tell the gm when the narrator could not write a proposal. */
export const proposalErrorMessage = (error: CopilotError): string => gmErrorMessage(error);

export const EMPTY_BLOCK_MESSAGE =
  'Ningún párrafo puede quedarse vacío: escribe algo o descarta la propuesta.';

export const NO_BOARD_MESSAGE =
  'Lleva primero un tablero al grupo: el narrador necesita saber dónde está la mesa.';

export const THINKING_MESSAGE = 'El máster está pensando…';
