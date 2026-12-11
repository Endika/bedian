import type {
  Campaign,
  CampaignAccess,
  CampaignKind,
  CampaignRole,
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
};

const failure = (error: unknown): Failure<CampaignStoreError> => failureOf(error, mapCampaignError);
const attempt = <T>(run: () => Promise<T>) => attemptOf(run, mapCampaignError);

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
