import type { GameSession } from './SessionGateway';
import { lastClosed, openSession } from './sessions';

/** A closed session as every person at the table reads it: the summary is the one for the group, and only once it is written. */
export type ListedSession = { number: number; startedAt: string; summary: string | null };

/** The session to recall: one whose summary for the group is written. */
export type Recap = ListedSession & { summary: string };

/** What a session says to the group: nothing until its summary is ready, and never why it is not. */
const summaryOf = (session: GameSession): string | null =>
  session.summaryState === 'ready' ? session.summary : null;

/** The closed sessions, the newest first, each with the summary for the group if there is one. */
export const listedSessions = (sessions: readonly GameSession[]): ListedSession[] =>
  sessions
    .filter((session) => session.endedAt !== null)
    .map((session) => ({
      number: session.number,
      startedAt: session.startedAt,
      summary: summaryOf(session),
    }))
    .sort((a, b) => b.number - a.number);

/**
 * What the table recalls on opening: the session that closed last, when its summary for the group is written and
 * the person has not read it yet. An earlier session is never recalled in its place: it is not «la última».
 */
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

/** Whether the summary of the last session is still to come and nobody plays on yet, so that it is worth waiting for. */
export const recapToCome = (sessions: readonly GameSession[]): boolean =>
  openSession(sessions) === null && lastClosed(sessions)?.summaryState === 'pending';

/** What this browser remembers of the recaps it has shown, per table. */
export type RecapMemory = {
  isSeen(number: number): boolean;
  see(number: number): void;
};

export function createRecapMemory(storage: Storage | null, campaignId: string): RecapMemory {
  const key = `bedian:session-recap:${campaignId}`;
  // With no storage both calls throw, as they do with one that refuses.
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
