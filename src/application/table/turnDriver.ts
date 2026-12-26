import type { AdvanceNext } from './TurnGateway';
import { type TurnState, waitsForAi } from './TurnState';

/** How long a step is overdue before a screen that did not start it takes it up. */
export const GRACE_MS = 10_000;

const JITTER_MIN_MS = 1_500;
const JITTER_SPAN_MS = 1_500;

/** `unit` in [0, 1); 1.5 to 3 s, so screens do not call at once. */
export const jitterOf = (unit: number): number => JITTER_MIN_MS + Math.floor(unit * JITTER_SPAN_MS);

export type Drive = 'advance-now' | 'idle' | { waitMs: number };

/**
 * The opener, or one told to run again, pushes at once; others step in only when work is overdue
 * (lease plus grace, retry due, or untaken step). Given jitter keeps each screen's wait stable.
 */
export function next(
  state: TurnState,
  now: number,
  me: string,
  lastAnswer: AdvanceNext | null,
  jitterMs: number,
): Drive {
  if (!waitsForAi(state)) return 'idle';
  const eager = state.openedBy === me || lastAnswer === 'run';
  const wait = eager ? 0 : jitterMs;
  let due: number;
  if (state.busyUntil !== null) due = state.busyUntil + GRACE_MS + wait;
  else if (state.retryAt !== null) due = state.retryAt + wait;
  else if (eager) return 'advance-now';
  else due = state.updatedAt + GRACE_MS + wait;
  return due <= now ? 'advance-now' : { waitMs: due - now };
}
