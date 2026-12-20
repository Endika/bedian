// Generated from src/infrastructure/supabase/serverSearchStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { encodeFog } from '../../application/board/fogCodec.ts';
import { packMap, schemaVersionOf } from '../../application/board/mapCodec.ts';
import type { SearchStore, SearchWriteResult } from '../../server/board/ports.ts';
import { type EventRow, type Json, toEventRow, toSpentChange } from './combatRows.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/** The slice of a service-role Supabase client that writes a search. It bypasses row level security: only for an Edge Function. */
export type ServerSearchApi = {
  rpc(
    fn: 'board_search',
    args: {
      p_campaign: string;
      p_board: string;
      p_board_version: number;
      p_request_key: string;
      p_token_id: string;
      p_events: readonly EventRow[];
      p_marks: readonly { zone_id: string; score: number; dc: number }[];
      p_bump: boolean;
      p_combat?: string;
      p_round?: number;
      p_position?: number;
      p_spent?: readonly Json[];
      p_snapshot?: unknown;
      p_secret?: unknown;
      p_schema_version?: number;
      p_explored?: string;
      p_seen?: readonly string[];
    },
  ): Reply<{ applied: boolean; reason?: string; board_version?: number }>;
};

export function createServerSearchStore(api: ServerSearchApi): SearchStore {
  return {
    async write(search): Promise<SearchWriteResult> {
      const { turn, doors } = search;
      const { data, error } = await api.rpc('board_search', {
        p_campaign: search.campaignId,
        p_board: search.boardId,
        p_board_version: search.boardVersion,
        p_request_key: search.requestKey,
        p_token_id: search.tokenId,
        p_events: search.events.map(toEventRow),
        p_marks: search.marks.map(({ zoneId, score, dc }) => ({ zone_id: zoneId, score, dc })),
        p_bump: search.found,
        ...(turn && {
          p_combat: turn.combatId,
          p_round: turn.round,
          p_position: turn.position,
          p_spent: turn.spent.map(toSpentChange),
        }),
        ...(doors && {
          p_snapshot: packMap(doors.shown),
          p_secret: packMap(doors.whole),
          p_schema_version: schemaVersionOf(doors.whole),
          p_explored: encodeFog(doors.sight.explored),
          p_seen: doors.sight.seen,
        }),
      });
      if (error || !data) throw new Error('search write failed');
      if (data.applied) return { ok: true, version: data.board_version as number };
      const reason = data.reason;
      if (
        reason === 'replayed' ||
        reason === 'stale' ||
        reason === 'turn_moved' ||
        reason === 'combat_running'
      ) {
        return { ok: false, reason };
      }
      throw new Error('search write failed');
    },
  };
}
