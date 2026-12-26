import type { GameSession } from './SessionGateway';
import { lastClosed, openSession } from './sessions';

export type ListedSession = { number: number; startedAt: string; summary: string | null };

export type Recap = ListedSession & { summary: string };

/** Null until ready; never says why. */
const summaryOf = (session: GameSession): string | null =>
  session.summaryState === 'ready' ? session.summary : null;

export const listedSessions = (sessions: readonly GameSession[]): ListedSession[] =>
  sessions
    .filter((session) => session.endedAt !== null)
    .map((session) => ({
      number: session.number,
      startedAt: session.startedAt,
      summary: summaryOf(session),
    }))
    .sort((a, b) => b.number - a.number);

/** Only the last closed session, if written and unread; never an earlier one instead. */
export function recapOf(
  sessions: readonly GameSession[],
  isSeen: (number: number) => boolean,
): Recap | null {
  const last = lastClosed(sessions);
  if (last === null) return null;
  const summary = summaryOf(last);
  if (summary === null || isSeen(last.number)) return null;
  return { number: last.number, startedAt: last.startedAt, summary };
}

/** Still to come and nobody plays yet, so worth waiting for. */
export const recapToCome = (sessions: readonly GameSession[]): boolean =>
  openSession(sessions) === null && lastClosed(sessions)?.summaryState === 'pending';

export type RecapMemory = {
  isSeen(number: number): boolean;
  see(number: number): void;
};

export function createRecapMemory(storage: Storage | null, campaignId: string): RecapMemory {
  const key = `bedian:session-recap:${campaignId}`;
  // With no storage both calls throw, as with one that refuses.
  const kept = storage as Storage;
  return {
    isSeen(number) {
      try {
        return Number(kept.getItem(key)) >= number;
      } catch {
        return false;
      }
    },
    see(number) {
      try {
        kept.setItem(key, String(number));
      } catch {
        // A browser that keeps nothing (private mode, full): the recap is shown again next time.
      }
    },
  };
}
