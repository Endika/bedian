import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../auth/messages';
import { integer, isObject, Mismatch, nullable, type Parser, string } from '../character/schema';
import type { GameSession, SessionError } from './SessionGateway';

/** The columns of a row of `game_sessions` the client reads: never `summary_gm`, which has no grant and fails a star. */
export const SESSION_COLUMNS = 'id, number, started_at, ended_at';

/** A session as a row or as the functions answer it; what else they say is not read. */
export const sessionOf: Parser<GameSession> = (value) => {
  if (!isObject(value)) throw new Mismatch();
  return {
    id: string(value.id),
    number: integer(value.number),
    startedAt: string(value.started_at),
    endedAt: nullable(string)(value.ended_at),
  };
};

/** The session that is going on, if there is one. */
export const openSession = (sessions: readonly GameSession[]): GameSession | null =>
  sessions.find((session) => session.endedAt === null) ?? null;

const MESSAGES: Record<SessionError, string> = {
  forbidden: 'Solo quien dirige la mesa puede empezar o cerrar una sesión.',
  not_ready: 'Las sesiones aún no están disponibles en este servidor.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

export const sessionErrorMessage = (error: SessionError): string => MESSAGES[error];
