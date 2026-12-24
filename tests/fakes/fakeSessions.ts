import type {
  GameSession,
  SessionError,
  SessionGateway,
  SummaryStatus,
} from '../../src/application/table/SessionGateway';

export type FakeSessions = SessionGateway & {
  /** The sessions of the table, oldest first. */
  sessions: GameSession[];
  /** What each call was, in order: `list`, `start`, `end`, `summarise` (with its number and whether it retries), `gmSummary` and `editSummary`. */
  calls: string[];
  /** The failure every call answers with, while there is one. */
  failure: SessionError | null;
  /** Nobody has played for hours: the open session is over. */
  idle: boolean;
  /** Holds every call until it settles: the way to click twice while one is on its way. */
  hold: (() => Promise<void>) | null;
  /** The summary for the game master of each session, by number. */
  gmSummaries: Map<number, string>;
  /** What asking for the summaries answers, while it is not a failure of the call. */
  summaryStatus: SummaryStatus;
};

/** A session that is open or has never had summaries. */
export const bareSession = (
  over: Partial<GameSession> & Pick<GameSession, 'id' | 'number' | 'startedAt' | 'endedAt'>,
): GameSession => ({
  summary: null,
  summaryState: over.endedAt === null ? 'none' : 'pending',
  summaryReason: null,
  summaryByHand: false,
  ...over,
});

/** The sessions of one table kept in memory: starting and closing behave as the functions of the database do. */
export function createFakeSessions(sessions: GameSession[] = []): FakeSessions {
  let tick = 0;
  const stamp = () => {
    tick += 1;
    return new Date(Date.UTC(2026, 11, 19, 20, 0, tick)).toISOString();
  };
  const open = () => fake.sessions.find((session) => session.endedAt === null) ?? null;
  const enter = async (call: string) => {
    fake.calls.push(call);
    await fake.hold?.();
    return fake.failure;
  };
  const fake: FakeSessions = {
    sessions,
    calls: [],
    failure: null,
    idle: false,
    hold: null,
    gmSummaries: new Map(),
    summaryStatus: 'ready',
    async list() {
      const error = await enter('list');
      return error ? { ok: false, error } : { ok: true, value: [...fake.sessions] };
    },
    async start() {
      const error = await enter('start');
      if (error) return { ok: false, error };
      const held = open();
      if (held) return { ok: true, value: { changed: false, session: held } };
      const session = bareSession({
        id: `s${fake.sessions.length + 1}`,
        number: fake.sessions.length + 1,
        startedAt: stamp(),
        endedAt: null,
      });
      fake.sessions.push(session);
      return { ok: true, value: { changed: true, session } };
    },
    async end() {
      const error = await enter('end');
      if (error) return { ok: false, error };
      const held = open();
      if (!held) return { ok: true, value: { changed: false, session: null } };
      held.endedAt = stamp();
      held.summaryState = 'pending';
      return { ok: true, value: { changed: true, session: held } };
    },
    async closeIdle() {
      const error = await enter('closeIdle');
      if (error) return { ok: false, error };
      const held = open();
      if (!held || !fake.idle) return { ok: true, value: { changed: false, session: null } };
      Object.assign(held, { endedAt: stamp(), summaryState: 'pending' });
      return { ok: true, value: { changed: true, session: held } };
    },
    async summarise(_campaignId, number, retry) {
      const error = await enter(`summarise ${number} ${retry}`);
      return error ? { ok: false, error } : { ok: true, value: fake.summaryStatus };
    },
    async gmSummary(_campaignId, number) {
      const error = await enter(`gmSummary ${number}`);
      return error
        ? { ok: false, error }
        : { ok: true, value: fake.gmSummaries.get(number) ?? null };
    },
    async editSummary(_campaignId, number, texts) {
      const error = await enter(`editSummary ${number}`);
      const held = fake.sessions.find((session) => session.number === number);
      if (error || !held) return { ok: false, error: error ?? 'invalid' };
      Object.assign(held, {
        summary: texts.summary === '' ? null : texts.summary,
        summaryState: 'ready',
        summaryReason: null,
        summaryByHand: true,
      });
      fake.gmSummaries.set(number, texts.summaryGm);
      return { ok: true, value: { ...held } };
    },
  };
  return fake;
}
