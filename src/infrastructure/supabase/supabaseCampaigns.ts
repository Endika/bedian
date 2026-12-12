import type {
  Campaign,
  CampaignAccess,
  CampaignKind,
  CampaignRole,
  CampaignSettings,
  CampaignStoreError,
} from '../../application/campaign/CampaignAccess';
import {
  attempt as attemptOf,
  type Failure,
  failure as failureOf,
  mapCampaignError,
} from './errors';

export type CampaignRow = {
  id: string;
  owner_id: string;
  title: string;
  profile_id: string;
  kind: CampaignKind;
  created_at: string;
};

export type ExportedCampaignRow = {
  id: string;
  title: string;
  profile_id: string;
  kind: CampaignKind;
  created_at: string;
  role: CampaignRole;
  member_count: number;
  owned_by_you: boolean;
};

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseCampaignsApi = {
  rpc(fn: 'ensure_sandbox', args: { p_profile_id: string }): Reply<CampaignRow>;
  rpc(fn: 'export_campaigns'): Reply<ExportedCampaignRow[]>;
  rpc(fn: 'set_physical_dice', args: { p_campaign: string; p_enabled: boolean }): Reply<boolean>;
  /** Row level security hides the campaigns the person does not belong to. */
  from(table: 'campaigns'): {
    select(columns: 'allow_physical_dice'): {
      eq(column: 'id', value: string): { maybeSingle(): Reply<{ allow_physical_dice: boolean }> };
    };
  };
};

const failure = (error: unknown): Failure<CampaignStoreError> => failureOf(error, mapCampaignError);
const attempt = <T>(run: () => Promise<T>) => attemptOf(run, mapCampaignError);

const NOT_ALLOWED = { ok: false, error: 'forbidden' } as const;

/** Like the other calls, but a refusal by the database says the person may not, not that something broke. */
const settingsFailure = (error: unknown): Failure<CampaignStoreError> =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === '42501'
    ? NOT_ALLOWED
    : failure(error);

const toCampaign = (row: CampaignRow): Campaign => ({
  id: row.id,
  title: row.title,
  profileId: row.profile_id,
  kind: row.kind,
  createdAt: row.created_at,
});

export function createSupabaseCampaigns(api: SupabaseCampaignsApi): CampaignAccess {
  return {
    ensureSandbox: (profileId) =>
      attempt(async () => {
        const { data, error } = await api.rpc('ensure_sandbox', { p_profile_id: profileId });
        return error || !data ? failure(error) : { ok: true, value: toCampaign(data) };
      }),

    getSettings: (campaignId) =>
      attempt(async () => {
        const { data, error } = await api
          .from('campaigns')
          .select('allow_physical_dice')
          .eq('id', campaignId)
          .maybeSingle();
        if (error) return failure(error);
        // A table the person does not belong to is not there for them.
        return data
          ? { ok: true, value: { allowPhysicalDice: data.allow_physical_dice } }
          : NOT_ALLOWED;
      }),

    setPhysicalDice: (campaignId, allowed) =>
      attempt(async () => {
        const { data, error } = await api.rpc('set_physical_dice', {
          p_campaign: campaignId,
          p_enabled: allowed,
        });
        if (error) return settingsFailure(error);
        return typeof data === 'boolean'
          ? { ok: true, value: { allowPhysicalDice: data } satisfies CampaignSettings }
          : failure(error);
      }),

    exportAll: () =>
      attempt(async () => {
        const { data, error } = await api.rpc('export_campaigns');
        if (error || !data) return failure(error);
        return {
          ok: true,
          value: data.map((row) => ({
            id: row.id,
            title: row.title,
            profileId: row.profile_id,
            kind: row.kind,
            createdAt: row.created_at,
            role: row.role,
            memberCount: row.member_count,
            ownedByYou: row.owned_by_you,
          })),
        };
      }),
  };
}
