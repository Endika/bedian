import type { AdvanceNext } from './TurnGateway';
import { type TurnState, waitsForAi } from './TurnState';

/** How long a step may be overdue before a screen that did not start it takes it up. */
export const GRACE_MS = 10_000;

const JITTER_MIN_MS = 1_500;
const JITTER_SPAN_MS = 1_500;

/** A wait of 1.5 to 3 seconds from a number in [0, 1), so that the screens of a table do not all call at once. */
export const jitterOf = (unit: number): number => JITTER_MIN_MS + Math.floor(unit * JITTER_SPAN_MS);

export type Drive = 'advance-now' | 'idle' | { waitMs: number };

/**
 * What this screen does about the round. Whoever opened it, and whoever was just told to run again,
 * pushes it on at once; every other screen only watches, and steps in when the work has been waiting
 * for longer than it should: a lease that ran out (plus a grace), a retry that is due, or a step that
 * nobody took up. The jitter is given, so that the same screen waits the same time on each look.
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
