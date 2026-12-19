import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../auth/messages';
import {
  boolean,
  integer,
  isObject,
  literal,
  Mismatch,
  nullable,
  type Parser,
  string,
} from '../character/schema';
import type { GameSession, SessionError, SummaryReason, SummaryState } from './SessionGateway';

/** The columns of a row of `game_sessions` the client reads: never `summary_gm`, which has no grant and fails a star. */
export const SESSION_COLUMNS =
  'id, number, started_at, ended_at, summary, summary_state, summary_error, summary_by_hand';

/** What the table keeps of a summary, in characters. */
export const SUMMARY_MAX_LENGTH = 8000;

const state = literal<SummaryState>('none', 'pending', 'ready', 'failed', 'empty');
const reason = literal<SummaryReason>(
  'out_of_budget',
  'unavailable',
  'timeout',
  'invalid_reply',
  'not_configured',
  'too_long',
);

/** A field a server that does not have the summaries yet leaves out: it reads as if there were no summary. */
const orElse =
  <T>(parse: Parser<T>, absent: T): Parser<T> =>
  (value) =>
    value === undefined ? absent : parse(value);

/** A session as a row or as the functions answer it; what else they say is not read. */
export const sessionOf: Parser<GameSession> = (value) => {
  if (!isObject(value)) throw new Mismatch();
  return {
    id: string(value.id),
    number: integer(value.number),
    startedAt: string(value.started_at),
    endedAt: nullable(string)(value.ended_at),
    summary: orElse(nullable(string), null)(value.summary),
    summaryState: orElse(state, 'none')(value.summary_state),
    summaryReason: orElse(nullable(reason), null)(value.summary_error),
    summaryByHand: orElse(boolean, false)(value.summary_by_hand),
  };
};

/** The session that is going on, if there is one. */
export const openSession = (sessions: readonly GameSession[]): GameSession | null =>
  sessions.find((session) => session.endedAt === null) ?? null;

/** The session that closed last, if any has. */
export const lastClosed = (sessions: readonly GameSession[]): GameSession | null =>
  sessions.reduce<GameSession | null>(
    (last, session) =>
      session.endedAt !== null && (last === null || session.number > last.number) ? session : last,
    null,
  );

const MESSAGES: Record<SessionError, string> = {
  forbidden: 'Solo quien dirige la mesa puede hacer esto con las sesiones.',
  not_ready: 'Las sesiones aún no están disponibles en este servidor.',
  not_found: 'No encontramos esa sesión.',
  invalid: `Escribe algún texto, de ${SUMMARY_MAX_LENGTH} caracteres como mucho.`,
  unavailable: 'El servidor no responde ahora mismo. Vuelve a intentarlo dentro de un rato.',
  bridge_down: 'El puente de IA local no responde.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

export const sessionErrorMessage = (error: SessionError): string => MESSAGES[error];

const WHY: Record<SummaryReason, string> = {
  out_of_budget: 'Se ha gastado lo previsto para la IA.',
  unavailable: 'La IA no ha respondido.',
  timeout: 'La IA ha tardado demasiado.',
  invalid_reply: 'La IA no ha devuelto un resumen que se pueda usar.',
  not_configured: 'La IA no está disponible aquí.',
  too_long: 'La sesión es demasiado larga para resumirla con la IA.',
};

/** What a person can do about the summaries of a session: ask for them, ask again, write them or read and correct them. */
export type SummaryAction = 'ask' | 'retry' | 'write' | 'read';

export type SummaryNotice = { text: string; actions: readonly SummaryAction[] };

/**
 * What the game master is told of the summaries of a closed session, and what they may do. `working`
 * is whether this page is waiting for them. A session still open, or one nobody has closed, has none.
 */
export function summaryNotice(session: GameSession, working: boolean): SummaryNotice | null {
  const { number } = session;
  switch (session.summaryState) {
    case 'none':
      return null;
    case 'pending':
      return working
        ? { text: `Escribiendo el resumen de la sesión ${number}…`, actions: [] }
        : {
            text: `El resumen de la sesión ${number} aún no está escrito.`,
            actions: ['ask', 'write'],
          };
    case 'failed': {
      const why = session.summaryReason === null ? '' : ` ${WHY[session.summaryReason]}`;
      return {
        text: `No se ha podido escribir el resumen de la sesión ${number}.${why}`,
        actions: session.summaryReason === 'too_long' ? ['write'] : ['retry', 'write'],
      };
    }
    case 'empty':
      return {
        text: `En la sesión ${number} no se dijo nada, así que no hay nada que resumir.`,
        actions: ['write'],
      };
    case 'ready':
      return {
        text: `Resumen de la sesión ${number}${session.summaryByHand ? ', escrito a mano' : ''}.`,
        actions: ['read'],
      };
  }
}
