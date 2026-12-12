// Generated from src/infrastructure/supabase/serverRollStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  CampaignMembership,
  InsertResult,
  NewRoll,
  RollRow,
  RollStore,
  StoreFailure,
} from '../../server/dice/ports.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/**
 * The slice of a service-role Supabase client the function uses. It bypasses row level security,
 * so it must only ever be built inside an Edge Function, never in the browser bundle.
 */
export type ServerRollsApi = {
  from(table: 'rolls'): {
    select(columns: '*'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        eq(column: 'request_key', value: string): { maybeSingle(): Reply<RollRow> };
      };
    };
    insert(row: NewRoll): { select(): { single(): Reply<RollRow> } };
  };
  from(table: 'campaign_members'): {
    select(columns: 'user_id'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        eq(column: 'user_id', value: string): { maybeSingle(): Reply<{ user_id: string }> };
      };
    };
  };
};

const FAILURES = new Map<string | undefined, StoreFailure>([
  ['23505', 'duplicate'],
  ['53400', 'rate_limited'],
  ['54000', 'campaign_full'],
]);

export function createServerRollStore(api: ServerRollsApi): RollStore {
  return {
    async findByKey(campaignId, requestKey) {
      const { data, error } = await api
        .from('rolls')
        .select('*')
        .eq('campaign_id', campaignId)
        .eq('request_key', requestKey)
        .maybeSingle();
      if (error) throw new Error('rolls lookup failed');
      return data;
    },

    async insert(roll): Promise<InsertResult> {
      const { data, error } = await api.from('rolls').insert(roll).select().single();
      if (error || !data) return { ok: false, error: FAILURES.get(error?.code) ?? 'unavailable' };
      return { ok: true, roll: data };
    },
  };
}

export function createServerMembership(api: ServerRollsApi): CampaignMembership {
  return {
    async isMember(campaignId, userId) {
      const { data, error } = await api
        .from('campaign_members')
        .select('user_id')
        .eq('campaign_id', campaignId)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw new Error('membership lookup failed');
      return data !== null;
    },
  };
}
