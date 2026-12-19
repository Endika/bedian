import type {
  GameSession,
  SessionError,
  SessionGateway,
} from '../../src/application/table/SessionGateway';

export type FakeSessions = SessionGateway & {
  /** The sessions of the table, oldest first. */
  sessions: GameSession[];
  /** What each call was, in order: `list`, `start` and `end`. */
  calls: string[];
  /** The failure every call answers with, while there is one. */
  failure: SessionError | null;
  /** Holds every call until it settles: the way to click twice while one is on its way. */
  hold: (() => Promise<void>) | null;
};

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
    hold: null,
    async list() {
      const error = await enter('list');
      return error ? { ok: false, error } : { ok: true, value: [...fake.sessions] };
    },
    async start() {
      const error = await enter('start');
      if (error) return { ok: false, error };
      const held = open();
      if (held) return { ok: true, value: { changed: false, session: held } };
      const session = {
        id: `s${fake.sessions.length + 1}`,
        number: fake.sessions.length + 1,
        startedAt: stamp(),
        endedAt: null,
      };
      fake.sessions.push(session);
      return { ok: true, value: { changed: true, session } };
    },
    async end() {
      const error = await enter('end');
      if (error) return { ok: false, error };
      const held = open();
      if (!held) return { ok: true, value: { changed: false, session: null } };
      held.endedAt = stamp();
      return { ok: true, value: { changed: true, session: held } };
    },
  };
  return fake;
}
