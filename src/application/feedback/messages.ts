import { accountErrorMessage } from '../account/messages';
import type { FeedbackError, FeedbackKind } from './FeedbackGateway';

export const KIND_LABELS: Readonly<Record<FeedbackKind, string>> = {
  bug: 'Algo falla',
  idea: 'Tengo una idea',
  praise: 'Me ha gustado',
};

const TOO_MANY_MESSAGE = 'Hoy ya has mandado muchos mensajes. Guarda este y mándalo mañana.';

export const feedbackErrorMessage = (error: FeedbackError): string =>
  error === 'too_many' ? TOO_MANY_MESSAGE : accountErrorMessage(error);
