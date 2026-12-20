// Generated from src/infrastructure/supabase/serverTrapStates.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TrapRead, TrapStates, ZoneAct } from '../../server/board/ports.ts';
import type { EventActor } from '../../server/gamelog/ports.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

const STATE_COLUMNS = 'zone_id, armed, times_sprung, pending_token_id, pending_key';

type StateRow = {
  zone_id: string;
  armed: boolean;
  times_sprung: number;
  pending_token_id: string | null;
  pending_key: string | null;
};

/** The slice of a service-role Supabase client that keeps what became of the traps and the zones that warn. */
export type ServerTrapApi = {
  from(table: 'board_secret_states'): {
    select(columns: typeof STATE_COLUMNS): {
      eq(column: 'board_id', value: string): Reply<StateRow[]>;
    };
  };
  from(table: 'board_secret_marks'): {
    select(columns: 'zone_id, token_id'): {
      eq(
        column: 'board_id',
        value: string,
      ): { eq(column: 'how', value: 'step'): Reply<{ zone_id: string; token_id: string }[]> };
    };
  };
  from(table: 'campaigns'): {
    select(columns: 'owner_id, gm_mode'): {
      eq(
        column: 'id',
        value: string,
      ): { maybeSingle(): Reply<{ owner_id: string; gm_mode: string }> };
    };
  };
  rpc(
    fn: 'board_trap_settle',
    args: { p_board_id: string; p_zone_id: string; p_key: string },
  ): Reply<unknown>;
  rpc(
    fn: 'board_secret_act',
    args: {
      p_board_id: string;
      p_zone_id: string;
      p_action: ZoneAct;
      p_dc: number | null;
      p_tokens: readonly string[] | null;
    },
  ): Reply<unknown>;
};

export function createServerTrapStates(api: ServerTrapApi): TrapStates {
  return {
    async read(boardId): Promise<TrapRead> {
      const [states, stepped] = await Promise.all([
        api.from('board_secret_states').select(STATE_COLUMNS).eq('board_id', boardId),
        api
          .from('board_secret_marks')
          .select('zone_id, token_id')
          .eq('board_id', boardId)
          .eq('how', 'step'),
      ]);
      if (states.error || states.data === null || stepped.error || stepped.data === null) {
        throw new Error('trap lookup failed');
      }
      return {
        states: states.data.map((row) => ({
          zoneId: row.zone_id,
          armed: row.armed,
          timesSprung: row.times_sprung,
          pendingTokenId: row.pending_token_id,
          pendingKey: row.pending_key,
        })),
        stepped: stepped.data.map((row) => ({ zoneId: row.zone_id, tokenId: row.token_id })),
      };
    },

    async settle(boardId, zoneId, key) {
      const { error } = await api.rpc('board_trap_settle', {
        p_board_id: boardId,
        p_zone_id: zoneId,
        p_key: key,
      });
      if (error) throw new Error('trap settle failed');
    },

    async act(boardId, zoneId, what, { dc, tokenIds }) {
      const { error } = await api.rpc('board_secret_act', {
        p_board_id: boardId,
        p_zone_id: zoneId,
        p_action: what,
        p_dc: what === 'found' ? dc : null,
        p_tokens: what === 'found' ? tokenIds : null,
      });
      if (error?.code === 'P0002') return false;
      if (error) throw new Error('zone action failed');
      return true;
    },
  };
}

/** Whoever signs the lines of a trap in a campaign: its owner when a person plays the game master, the AI otherwise. */
export function createServerTrapAuthors(
  api: ServerTrapApi,
): (campaignId: string) => Promise<EventActor> {
  return async (campaignId) => {
    const { data, error } = await api
      .from('campaigns')
      .select('owner_id, gm_mode')
      .eq('id', campaignId)
      .maybeSingle();
    if (error || !data) throw new Error('campaign lookup failed');
    return data.gm_mode === 'humano'
      ? { kind: 'person', userId: data.owner_id }
      : { kind: 'ai_gm' };
  };
}
