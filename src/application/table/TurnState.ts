import { GM_DOINGS, type GmDoing } from '../../domain/campaign/gmDoing';
import {
  integer,
  literal,
  Mismatch,
  nullable,
  type Parser,
  readOrNull,
  shape,
  string,
} from '../../domain/shared/schema';

/** Only the granted columns, never the lease. */
export const TURN_COLUMNS =
  'round, phase, gm_step, opened_by, acting_seat_id, attempts, retry_at, last_error, busy_until, updated_at, doing, step, max_steps';

/** Per step, before the round gives up. */
export const MAX_ATTEMPTS = 3;

export type TurnPhase = 'players' | 'gm' | 'companions';

export type GmStep = 'ai' | 'review' | 'person';

export type TurnFailure =
  'unavailable' | 'timeout' | 'invalid_reply' | 'out_of_budget' | 'no_board' | 'not_configured';

/** Instants in ms since the epoch. */
export type TurnState = {
  round: number;
  phase: TurnPhase;
  gmStep: GmStep | null;
  openedBy: string | null;
  actingSeatId: string | null;
  attempts: number;
  retryAt: number | null;
  lastError: TurnFailure | null;
  busyUntil: number | null;
  updatedAt: number;
  /** What the AI game master is at; null before its first step. */
  progress: GmProgress | null;
};

export type GmProgress = { doing: GmDoing; step: number; maxSteps: number };

/** A table that never had a round is with the players. */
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
  progress: null,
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
  doing: nullable(literal<GmDoing>(...GM_DOINGS)),
  step: nullable(integer),
  max_steps: nullable(integer),
});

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
    progress:
      read.doing === null || read.step === null || read.max_steps === null
        ? null
        : { doing: read.doing, step: read.step, maxSteps: read.max_steps },
  };
}

/** The game master's step or the companions'; only the game master's phase has a step. */
export function waitsForAi(state: TurnState): boolean {
  return state.phase === 'companions' || state.gmStep === 'ai';
}
