import { type GameEvent, gameEventFromRow } from '../../src/application/gamelog/GameEvent';
import type { GameLogError, GameLogGateway } from '../../src/application/gamelog/GameLogGateway';
import { createMessageHandler } from '../../src/server/gamelog/messageHandler';
import type {
  AppendResult,
  GameEventRow,
  GameEventStore,
  NewGameEvent,
} from '../../src/server/gamelog/ports';

type Stored = GameEventRow & { campaign_id: string; audience: string | null; key: string | null };

export type FakeGameLog = {
  /** The gateway as one person sees it: the real handler over an in-memory record. */
  as(userId: string): GameLogGateway;
  /** Makes a person a member of a table, as `gm` or `player`. */
  seat(campaignId: string, userId: string, role?: 'gm' | 'player'): void;
  /** The store the handlers write to, for the server side. */
  store: GameEventStore & { rows: Stored[] };
  /** What `exportMine` hands over. */
  mine: object[];
  /** What `exportSessions` hands over. */
  sessions: object[];
  /** What `exportWear` hands over. */
  wear: object[];
};

export type FakeGameLogOptions = { perMinute?: number };

export function createFakeGameLog(options: FakeGameLogOptions = {}): FakeGameLog {
  const rows: Stored[] = [];
  const roles = new Map<string, 'gm' | 'player'>();
  const roleKey = (campaignId: string, userId: string) => `${campaignId}/${userId}`;
  const lastSeq = new Map<string, number>();
  let tick = 0;

  const store: FakeGameLog['store'] = {
    rows,
    async append(event: NewGameEvent): Promise<AppendResult> {
      const again = event.requestKey
        ? rows.find((row) => row.campaign_id === event.campaignId && row.key === event.requestKey)
        : undefined;
      if (again) {
        const same =
          again.kind === event.kind &&
          again.actor_user_id === (event.actor.kind === 'person' ? event.actor.userId : null);
        return same ? { ok: true, event: again } : { ok: false, error: 'forbidden' };
      }
      const body = event.body as { roll_id?: string };
      const revealed =
        event.kind === 'roll_revealed'
          ? rows.find(
              (row) =>
                row.campaign_id === event.campaignId &&
                row.kind === 'roll_revealed' &&
                (row.body as { roll_id?: string }).roll_id === body.roll_id,
            )
          : undefined;
      if (revealed) return { ok: true, event: revealed };
      if (options.perMinute !== undefined && rows.length >= options.perMinute) {
        return { ok: false, error: 'rate_limited' };
      }
      const seq = (lastSeq.get(event.campaignId) ?? 0) + 1;
      lastSeq.set(event.campaignId, seq);
      tick += 1;
      const row: Stored = {
        campaign_id: event.campaignId,
        seq,
        actor_kind: event.actor.kind,
        actor_user_id: event.actor.kind === 'person' ? event.actor.userId : null,
        actor_seat_id: event.actor.kind === 'companion' ? event.actor.seatId : null,
        kind: event.kind,
        visibility: event.visibility,
        body: event.body,
        created_at: new Date(Date.UTC(2027, 0, 1, 0, 0, tick)).toISOString(),
        audience: event.audienceUserId,
        key: event.requestKey,
      };
      rows.push(row);
      return { ok: true, event: row };
    },
  };

  const fake: FakeGameLog = {
    store,
    mine: [],
    sessions: [],
    wear: [],
    seat: (campaignId, userId, role = 'player') => roles.set(roleKey(campaignId, userId), role),
    as(userId) {
      const say = createMessageHandler({
        store,
        membership: {
          roleOf: async (campaignId, who) => roles.get(roleKey(campaignId, who)) ?? null,
        },
        sessions: { resume: async () => {} },
      });
      const readable = (campaignId: string): Stored[] => {
        const role = roles.get(roleKey(campaignId, userId));
        return rows
          .filter((row) => row.campaign_id === campaignId && role !== undefined)
          .filter(
            (row) =>
              row.visibility === 'all' ||
              row.actor_user_id === userId ||
              row.audience === userId ||
              (row.visibility === 'gm' && role === 'gm'),
          );
      };
      const strip = ({ campaign_id, audience, key, ...row }: Stored) => ({ ...row });
      const events = (list: Stored[]): GameEvent[] =>
        list.flatMap((row) => gameEventFromRow(strip(row)) ?? []);
      const page = (list: Stored[]) => {
        const newest = list.slice(-50);
        return {
          events: events(newest),
          older: list.length > 50 ? (newest[0]?.seq ?? null) : null,
          newest: list.at(-1)?.seq ?? null,
        };
      };
      const toError = (error: string): { ok: false; error: GameLogError } => ({
        ok: false,
        error: error === 'unavailable' ? 'unknown' : (error as GameLogError),
      });
      return {
        async say(request) {
          const reply = await say(userId, request);
          if (!reply.ok) return toError(reply.error);
          const event = gameEventFromRow(strip(reply.event as Stored));
          return event ? { ok: true, value: event } : { ok: false, error: 'unknown' };
        },
        latest: async (campaignId) => ({ ok: true, value: page(readable(campaignId)) }),
        older: async (campaignId, before) => ({
          ok: true,
          value: page(readable(campaignId).filter((row) => row.seq < before)),
        }),
        newer: async (campaignId, after) => {
          const list = readable(campaignId).filter((row) => row.seq > after);
          return { ok: true, value: { events: events(list), newest: list.at(-1)?.seq ?? after } };
        },
        exportMine: async () => ({ ok: true, value: fake.mine }),
        exportSessions: async () => ({ ok: true, value: fake.sessions }),
        exportWear: async () => ({ ok: true, value: fake.wear }),
      };
    },
  };
  return fake;
}
