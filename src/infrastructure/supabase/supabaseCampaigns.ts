import type {
  Campaign,
  CampaignAccess,
  CampaignKind,
  CampaignRole,
  CampaignSettings,
  CampaignStoreError,
  CampaignSummary,
  ExportedCampaign,
} from '../../application/campaign/CampaignAccess';
import { checkCampaignTitle } from '../../domain/campaign/campaignTitle';
import { SRD_MECHANICS_ID } from '../../domain/mechanics/mechanicsIds';
import {
  attempt as attemptOf,
  type Failure,
  failure as failureOf,
  mapCampaignError,
} from './errors';
import { tableSettingsFromRow } from './tableSettingsRow';

export type CampaignRow = {
  id: string;
  owner_id: string;
  title: string;
  profile_id: string;
  kind: CampaignKind;
  created_at: string;
};

type TableSettingsColumns = {
  play_mode: string;
  gm_mode: string;
  lines: string[];
  veils: string[];
  romance: boolean;
  distance_unit: string;
  reply_length: string;
  bar_colors: string[];
};

export type SettingsRow = TableSettingsColumns & { owner_id: string; allow_physical_dice: boolean };

export type ExportedCampaignRow = TableSettingsColumns & {
  id: string;
  title: string;
  profile_id: string;
  kind: CampaignKind;
  created_at: string;
  role: CampaignRole;
  member_count: number;
  owned_by_you: boolean;
};

export type CampaignSummaryRow = {
  /** Missing while its migration is not live. */
  ended?: boolean;
  id: string;
  title: string;
  kind: CampaignKind;
  role: CampaignRole;
  member_count: number;
  created_at: string;
};

/** What a new campaign gives back; the owner is the person, so it is not asked for. */
export type CreatedCampaignRow = Omit<CampaignRow, 'owner_id'>;

const CREATED_COLUMNS = 'id,title,profile_id,kind,created_at';
const SETTINGS_COLUMNS =
  'owner_id,allow_physical_dice,play_mode,gm_mode,lines,veils,romance,distance_unit,reply_length,bar_colors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseCampaignsApi = {
  rpc(fn: 'ensure_sandbox', args: { p_profile_id: string }): Reply<CampaignRow>;
  rpc(fn: 'list_my_campaigns'): Reply<CampaignSummaryRow[]>;
  rpc(fn: 'export_campaigns'): Reply<ExportedCampaignRow[]>;
  rpc(fn: 'set_physical_dice', args: { p_campaign: string; p_enabled: boolean }): Reply<boolean>;
  rpc(fn: 'delete_campaign' | 'leave_campaign', args: { p_campaign: string }): Reply<unknown>;
  /** Its one argument is named `c` in the database. */
  rpc(fn: 'is_campaign_gm', args: { c: string }): Reply<boolean>;
  rpc(
    fn: 'set_campaign_settings',
    args: {
      p_campaign: string;
      p_play_mode: string;
      p_gm_mode: string;
      p_lines: string[];
      p_veils: string[];
      p_romance: boolean;
      p_distance_unit: string;
      p_reply_length: string;
      p_bar_colors: string[];
    },
  ): Reply<unknown>;
  /** Row level security hides the campaigns the person does not belong to. */
  from(table: 'campaigns'): {
    insert(row: { title: string; profile_id: string; kind: 'campaign' }): {
      select(columns: typeof CREATED_COLUMNS): { single(): Reply<CreatedCampaignRow> };
    };
    select(columns: typeof SETTINGS_COLUMNS): {
      eq(column: 'id', value: string): { maybeSingle(): Reply<SettingsRow> };
    };
  };
};

const failure = (error: unknown): Failure<CampaignStoreError> => failureOf(error, mapCampaignError);
const attempt = <T>(run: () => Promise<T>) => attemptOf(run, mapCampaignError);

const INVALID = { ok: false, error: 'invalid' } as const;
const NOT_ALLOWED = { ok: false, error: 'forbidden' } as const;
const GONE = { ok: true, value: null } as const;

/**
 * Like the other calls, but a refusal by the database says the person may not, not that something
 * broke. Only called with an error that is there.
 */
const settingsFailure = (error: unknown): Failure<CampaignStoreError> =>
  (error as { code?: unknown }).code === '42501' ? NOT_ALLOWED : failure(error);

const toCampaign = (row: CreatedCampaignRow): Campaign => ({
  id: row.id,
  title: row.title,
  profileId: row.profile_id,
  kind: row.kind,
  createdAt: row.created_at,
});

const isText = (value: unknown): value is string => typeof value === 'string';
const isKind = (value: unknown): value is CampaignKind =>
  value === 'sandbox' || value === 'campaign';
const isRole = (value: unknown): value is CampaignRole => value === 'gm' || value === 'player';

/** The row as the database promises it, or null when it is not. */
function toCreated(row: CreatedCampaignRow): CreatedCampaignRow | null {
  const { id, title, profile_id: profileId, kind, created_at: createdAt } = row;
  if (!isText(id) || !isText(title) || !isText(profileId) || !isKind(kind) || !isText(createdAt)) {
    return null;
  }
  return row;
}

function toSummary(row: CampaignSummaryRow): CampaignSummary | null {
  const { id, title, kind, role, member_count: memberCount, created_at: createdAt } = row;
  if (
    !isText(id) ||
    !isText(title) ||
    !isKind(kind) ||
    !isRole(role) ||
    !Number.isInteger(memberCount) ||
    !isText(createdAt)
  ) {
    return null;
  }
  return { id, title, kind, role, memberCount, createdAt, ended: row.ended === true };
}

export function createSupabaseCampaigns(api: SupabaseCampaignsApi): CampaignAccess {
  const readSettings = async (
    campaignId: string,
  ): Promise<{ ok: true; value: CampaignSettings } | Failure<CampaignStoreError>> => {
    const { data, error } = await api
      .from('campaigns')
      .select(SETTINGS_COLUMNS)
      .eq('id', campaignId)
      .maybeSingle();
    if (error) return failure(error);
    // A table the person does not belong to is not there for them.
    if (!data) return NOT_ALLOWED;
    const table = tableSettingsFromRow(data);
    if (!table || typeof data.owner_id !== 'string') return failure(null);
    if (typeof data.allow_physical_dice !== 'boolean') return failure(null);
    const gm = await api.rpc('is_campaign_gm', { c: campaignId });
    if (gm.error || typeof gm.data !== 'boolean') return failure(gm.error);
    return {
      ok: true,
      value: {
        ...table,
        allowPhysicalDice: data.allow_physical_dice,
        role: gm.data ? 'gm' : 'player',
        gmId: data.owner_id,
      },
    };
  };

  return {
    create: (title) =>
      attempt(async () => {
        const checked = checkCampaignTitle(title);
        if (!checked.ok) return INVALID;
        const { data, error } = await api
          .from('campaigns')
          .insert({ title: checked.title, profile_id: SRD_MECHANICS_ID, kind: 'campaign' })
          .select(CREATED_COLUMNS)
          .single();
        if (error || !data) return failure(error);
        const created = toCreated(data);
        return created ? { ok: true, value: toCampaign(created) } : failure(null);
      }),

    listMine: () =>
      attempt(async () => {
        const { data, error } = await api.rpc('list_my_campaigns');
        if (error || !data) return failure(error);
        const listed: CampaignSummary[] = [];
        for (const row of data) {
          const summary = toSummary(row);
          if (!summary) return failure(null);
          listed.push(summary);
        }
        return { ok: true, value: listed };
      }),

    ensureSandbox: (profileId) =>
      attempt(async () => {
        const { data, error } = await api.rpc('ensure_sandbox', { p_profile_id: profileId });
        return error || !data ? failure(error) : { ok: true, value: toCampaign(data) };
      }),

    getSettings: (campaignId) => attempt(() => readSettings(campaignId)),

    setPhysicalDice: (campaignId, allowed) =>
      attempt(async () => {
        const { data, error } = await api.rpc('set_physical_dice', {
          p_campaign: campaignId,
          p_enabled: allowed,
        });
        if (error) return settingsFailure(error);
        if (typeof data !== 'boolean') return failure(error);
        const read = await readSettings(campaignId);
        return read.ok ? { ok: true, value: { ...read.value, allowPhysicalDice: data } } : read;
      }),

    setTableSettings: (campaignId, settings) =>
      attempt(async () => {
        const { error } = await api.rpc('set_campaign_settings', {
          p_campaign: campaignId,
          p_play_mode: settings.playMode,
          p_gm_mode: settings.gmMode,
          p_lines: [...settings.lines],
          p_veils: [...settings.veils],
          p_romance: settings.romance,
          p_distance_unit: settings.distanceUnit,
          p_reply_length: settings.replyLength,
          p_bar_colors: [...settings.barColors],
        });
        return error ? settingsFailure(error) : readSettings(campaignId);
      }),

    deleteCampaign: (campaignId) =>
      attempt(async () => {
        const { error } = await api.rpc('delete_campaign', { p_campaign: campaignId });
        return error ? settingsFailure(error) : GONE;
      }),

    leaveCampaign: (campaignId) =>
      attempt(async () => {
        const { error } = await api.rpc('leave_campaign', { p_campaign: campaignId });
        return error ? settingsFailure(error) : GONE;
      }),

    exportAll: () =>
      attempt(async () => {
        const { data, error } = await api.rpc('export_campaigns');
        if (error || !data) return failure(error);
        const exported: ExportedCampaign[] = [];
        for (const row of data) {
          const table = tableSettingsFromRow(row);
          if (!table) return failure(null);
          exported.push({
            id: row.id,
            title: row.title,
            profileId: row.profile_id,
            kind: row.kind,
            createdAt: row.created_at,
            ...table,
            role: row.role,
            memberCount: row.member_count,
            ownedByYou: row.owned_by_you,
          });
        }
        return { ok: true, value: exported };
      }),
  };
}
