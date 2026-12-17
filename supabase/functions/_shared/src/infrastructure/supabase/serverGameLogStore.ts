// Generated from src/infrastructure/supabase/serverGameLogStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  AppendFailure,
  AppendResult,
  GameEventRow,
  GameEventStore,
  NewGameEvent,
} from '../../server/gamelog/ports.ts';

/**
 * The slice of a service-role Supabase client the function uses. It bypasses row level security,
 * so it must only ever be built inside an Edge Function, never in the browser bundle.
 */
export type ServerGameLogApi = {
  rpc(
    fn: 'append_game_event',
    args: {
      p_campaign: string;
      p_actor_kind: 'person' | 'ai_gm' | 'companion';
      p_actor_user: string | null;
      p_actor_seat: string | null;
      p_kind: string;
      p_visibility: string;
      p_audience: string | null;
      p_body: unknown;
      p_request_key: string | null;
    },
  ): PromiseLike<{ data: GameEventRow | null; error: { code?: string } | null }>;
};

const FAILURES = new Map<string | undefined, AppendFailure>([
  ['42501', 'forbidden'],
  ['53400', 'rate_limited'],
  ['BD002', 'daily_limit'],
  ['54000', 'campaign_full'],
]);

/** The columns a reader needs, whatever else the function answers with. */
const projected = (row: GameEventRow): GameEventRow => ({
  seq: row.seq,
  actor_kind: row.actor_kind,
  actor_user_id: row.actor_user_id,
  actor_seat_id: row.actor_seat_id,
  kind: row.kind,
  visibility: row.visibility,
  body: row.body,
  created_at: row.created_at,
});

export function createServerGameEventStore(api: ServerGameLogApi): GameEventStore {
  return {
    async append(event: NewGameEvent): Promise<AppendResult> {
      const { data, error } = await api.rpc('append_game_event', {
        p_campaign: event.campaignId,
        p_actor_kind: event.actor.kind,
        p_actor_user: event.actor.kind === 'person' ? event.actor.userId : null,
        p_actor_seat: event.actor.kind === 'companion' ? event.actor.seatId : null,
        p_kind: event.kind,
        p_visibility: event.visibility,
        p_audience: event.audienceUserId,
        p_body: event.body,
        p_request_key: event.requestKey,
      });
      if (error || !data) return { ok: false, error: FAILURES.get(error?.code) ?? 'unavailable' };
      return { ok: true, event: projected(data) };
    },
  };
}
