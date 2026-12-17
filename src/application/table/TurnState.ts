import {
  integer,
  literal,
  Mismatch,
  nullable,
  type Parser,
  readOrNull,
  shape,
  string,
} from '../character/schema';

/** The columns of a row of `turn_states` the client reads: the ones granted to it, never the lease. */
export const TURN_COLUMNS =
  'round, phase, gm_step, opened_by, acting_seat_id, attempts, retry_at, last_error, busy_until, updated_at';

/** How many times a step is tried before the round gives up on it. */
export const MAX_ATTEMPTS = 3;

export type TurnPhase = 'players' | 'gm' | 'companions';

/** Who answers for the game master: the AI, a person reviewing the copilot's proposal, or a person. */
export type GmStep = 'ai' | 'review' | 'person';

export type TurnFailure =
  | 'unavailable'
  | 'timeout'
  | 'invalid_reply'
  | 'out_of_budget'
  | 'no_board'
  | 'not_configured';

/** The round of a table as every screen sees it. Instants are milliseconds since the epoch. */
export type TurnState = {
  round: number;
  phase: TurnPhase;
  gmStep: GmStep | null;
  openedBy: string | null;
  actingSeatId: string | null;
  /** The attempts that failed in the step that is under way. */
  attempts: number;
  retryAt: number | null;
  lastError: TurnFailure | null;
  busyUntil: number | null;
  updatedAt: number;
};

/** A table that has never had a round: it is with the players. */
export const IDLE_TURN: TurnState = {
  round: 0,
  phase: 'players',
  gmStep: null,
  openedBy: null,
  actingSeatId: null,
  attempts: 0,
  retryAt: null,
  lastError: null,
  busyUntil: null,
  updatedAt: 0,
};

const instant: Parser<number> = (value) => {
  const at = typeof value === 'string' ? Date.parse(value) : Number.NaN;
  if (Number.isNaN(at)) throw new Mismatch();
  return at;
};

const row = shape({
  round: integer,
  phase: literal<TurnPhase>('players', 'gm', 'companions'),
  gm_step: nullable(literal<GmStep>('ai', 'review', 'person')),
  opened_by: nullable(string),
  acting_seat_id: nullable(string),
  attempts: integer,
  retry_at: nullable(instant),
  last_error: nullable(
    literal<TurnFailure>(
      'unavailable',
      'timeout',
      'invalid_reply',
      'out_of_budget',
      'no_board',
      'not_configured',
    ),
  ),
  busy_until: nullable(instant),
  updated_at: instant,
});

/** Reads a row of `turn_states`, or null when it is not exactly what the table keeps. */
export function turnStateFromRow(raw: unknown): TurnState | null {
  const read = readOrNull(row, raw);
  if (read === null || (read.phase === 'gm') !== (read.gm_step !== null)) return null;
  return {
    round: read.round,
    phase: read.phase,
    gmStep: read.gm_step,
    openedBy: read.opened_by,
    actingSeatId: read.acting_seat_id,
    attempts: read.attempts,
    retryAt: read.retry_at,
    lastError: read.last_error,
    busyUntil: read.busy_until,
    updatedAt: read.updated_at,
  };
}

/** Whether the round waits for the AI: the game master's own step, or the companions. Only the game master's phase has a step. */
export function waitsForAi(state: TurnState): boolean {
  return state.phase === 'companions' || state.gmStep === 'ai';
}
