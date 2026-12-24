// Generated from src/infrastructure/supabase/serverRollStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { ROLL_COLUMNS } from '../../application/dice/RollMessage.ts';
import type {
  CampaignMembership,
  CampaignRole,
  CampaignSettings,
  InsertResult,
  NewHiddenRoll,
  NewRoll,
  RevealResult,
  RevealStore,
  RollRow,
  RollSecretRow,
  RollSecrets,
  RollStore,
  StoreFailure,
} from '../../server/dice/ports.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

const SECRET_COLUMNS = 'roll_id, outcome, outcome_text, total, success, salt';

/**
 * The slice of a service-role Supabase client the function uses. It bypasses row level security,
 * so it must only ever be built inside an Edge Function, never in the browser bundle.
 */
export type ServerRollsApi = {
  from(table: 'rolls'): {
    select(columns: typeof ROLL_COLUMNS): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        eq(column: 'request_key', value: string): { maybeSingle(): Reply<RollRow> };
      };
    };
    insert(row: NewRoll): {
      select(columns: typeof ROLL_COLUMNS): { single(): Reply<RollRow> };
    };
  };
  from(table: 'roll_secrets'): {
    select(columns: typeof SECRET_COLUMNS): {
      eq(column: 'roll_id', value: string): { maybeSingle(): Reply<RollSecretRow> };
    };
  };
  from(table: 'campaign_members'): {
    select(columns: 'role'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        eq(column: 'user_id', value: string): { maybeSingle(): Reply<{ role: CampaignRole }> };
      };
    };
  };
  from(table: 'campaigns'): {
    select(columns: 'allow_physical_dice'): {
      eq(column: 'id', value: string): { maybeSingle(): Reply<{ allow_physical_dice: boolean }> };
    };
  };
  rpc(
    fn: 'insert_hidden_roll',
    args: { p_roll: NewHiddenRoll; p_secret: RollSecretRow },
  ): { select(columns: typeof ROLL_COLUMNS): Reply<RollRow> };
  rpc(
    fn: 'reveal_roll',
    args: { p_roll_id: string; p_user_id: string },
  ): { select(columns: typeof ROLL_COLUMNS): Reply<RollRow> };
};

const FAILURES = new Map<string | undefined, StoreFailure>([
  ['23505', 'duplicate'],
  ['53400', 'rate_limited'],
  ['54000', 'campaign_full'],
  ['42501', 'forbidden'],
]);

export function createServerRollStore(api: ServerRollsApi): RollStore {
  return {
    async findByKey(campaignId, requestKey) {
      const { data, error } = await api
        .from('rolls')
        .select(ROLL_COLUMNS)
        .eq('campaign_id', campaignId)
        .eq('request_key', requestKey)
        .maybeSingle();
      if (error) throw new Error('rolls lookup failed');
      return data;
    },

    async insert(roll): Promise<InsertResult> {
      const { data, error } = await api.from('rolls').insert(roll).select(ROLL_COLUMNS).single();
      if (error || !data) return { ok: false, error: FAILURES.get(error?.code) ?? 'unavailable' };
      return { ok: true, roll: data };
    },

    async insertHidden(roll, secret): Promise<InsertResult> {
      const { data, error } = await api
        .rpc('insert_hidden_roll', { p_roll: roll, p_secret: secret })
        .select(ROLL_COLUMNS);
      if (error || !data) return { ok: false, error: FAILURES.get(error?.code) ?? 'unavailable' };
      return { ok: true, roll: data };
    },
  };
}

export function createServerRevealStore(api: ServerRollsApi): RevealStore {
  return {
    async reveal(rollId, userId): Promise<RevealResult> {
      const { data, error } = await api
        .rpc('reveal_roll', { p_roll_id: rollId, p_user_id: userId })
        .select(ROLL_COLUMNS);
      if (error || !data) {
        return { ok: false, error: error?.code === '42501' ? 'forbidden' : 'unavailable' };
      }
      return { ok: true, roll: data };
    },
  };
}

export function createServerRollSecrets(api: ServerRollsApi): RollSecrets {
  return {
    async secretOf(rollId) {
      const { data, error } = await api
        .from('roll_secrets')
        .select(SECRET_COLUMNS)
        .eq('roll_id', rollId)
        .maybeSingle();
      if (error) throw new Error('roll secret lookup failed');
      return data;
    },
  };
}

export function createServerMembership(api: ServerRollsApi): CampaignMembership {
  return {
    async roleOf(campaignId, userId) {
      const { data, error } = await api
        .from('campaign_members')
        .select('role')
        .eq('campaign_id', campaignId)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw new Error('membership lookup failed');
      return data?.role ?? null;
    },
  };
}

export function createServerSettings(api: ServerRollsApi): CampaignSettings {
  return {
    async allowsPhysicalDice(campaignId) {
      const { data, error } = await api
        .from('campaigns')
        .select('allow_physical_dice')
        .eq('id', campaignId)
        .maybeSingle();
      if (error) throw new Error('campaign lookup failed');
      return data?.allow_physical_dice === true;
    },
  };
}
