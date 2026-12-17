import type { CopilotError } from './CopilotGateway';
import { gmErrorMessage } from './gmMessages';
import type { BudgetScope } from './TextModel';

/** The narrator is not waiting for a gm's word, but for the proposal on the table. */
const GONE = 'Esa propuesta ya no está pendiente: otra persona la ha aprobado o descartado.';

/** What to tell the gm when a proposal could not be approved or thrown away. */
export const decisionErrorMessage = (error: CopilotError, scope?: BudgetScope): string =>
  error === 'not_found' || error === 'invalid_request' ? GONE : gmErrorMessage(error, scope);

/** What to tell the gm when the narrator could not write a proposal. */
export const proposalErrorMessage = (error: CopilotError, scope?: BudgetScope): string =>
  gmErrorMessage(error, scope);

export const NOTHING_LEFT_MESSAGE =
  'No queda nada que publicar: deshaz algún párrafo o descarta la propuesta.';

export const EMPTY_BLOCK_MESSAGE =
  'Ningún párrafo puede quedarse vacío: escribe algo o descarta la propuesta.';

export const NO_BOARD_MESSAGE =
  'Lleva primero un tablero al grupo: el narrador necesita saber dónde está la mesa.';

export const THINKING_MESSAGE = 'El máster está pensando…';
