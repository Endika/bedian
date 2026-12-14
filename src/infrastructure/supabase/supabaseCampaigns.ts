import type {
  Campaign,
  CampaignAccess,
  CampaignKind,
  CampaignRole,
  CampaignSettings,
  CampaignStoreError,
  ExportedCampaign,
} from '../../application/campaign/CampaignAccess';
import { GM_MODES, PLAY_MODES, type TableSettings } from '../../domain/campaign/tableSettings';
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

type TableSettingsColumns = {
  play_mode: string;
  gm_mode: string;
  lines: string[];
  veils: string[];
  romance: boolean;
};

export type SettingsRow = TableSettingsColumns & { allow_physical_dice: boolean };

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

const SETTINGS_COLUMNS = 'allow_physical_dice,play_mode,gm_mode,lines,veils,romance';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseCampaignsApi = {
  rpc(fn: 'ensure_sandbox', args: { p_profile_id: string }): Reply<CampaignRow>;
  rpc(fn: 'export_campaigns'): Reply<ExportedCampaignRow[]>;
  rpc(fn: 'set_physical_dice', args: { p_campaign: string; p_enabled: boolean }): Reply<boolean>;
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
    },
  ): Reply<unknown>;
  /** Row level security hides the campaigns the person does not belong to. */
  from(table: 'campaigns'): {
    select(columns: typeof SETTINGS_COLUMNS): {
      eq(column: 'id', value: string): { maybeSingle(): Reply<SettingsRow> };
    };
  };
};

const failure = (error: unknown): Failure<CampaignStoreError> => failureOf(error, mapCampaignError);
const attempt = <T>(run: () => Promise<T>) => attemptOf(run, mapCampaignError);

const NOT_ALLOWED = { ok: false, error: 'forbidden' } as const;

/**
 * Like the other calls, but a refusal by the database says the person may not, not that something
 * broke. Only called with an error that is there.
 */
const settingsFailure = (error: unknown): Failure<CampaignStoreError> =>
  (error as { code?: unknown }).code === '42501' ? NOT_ALLOWED : failure(error);

const toCampaign = (row: CampaignRow): Campaign => ({
  id: row.id,
  title: row.title,
  profileId: row.profile_id,
  kind: row.kind,
  createdAt: row.created_at,
});

const isText = (value: unknown): value is string => typeof value === 'string';
const isTextList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isText);

/** What the database sent, or null when it is not the shape the table promises. */
function toTableSettings(row: TableSettingsColumns): TableSettings | null {
  const { play_mode: playMode, gm_mode: gmMode, lines, veils, romance } = row;
  const play = PLAY_MODES.find((mode) => mode === playMode);
  const gm = GM_MODES.find((mode) => mode === gmMode);
  if (!play || !gm || !isTextList(lines) || !isTextList(veils) || typeof romance !== 'boolean') {
    return null;
  }
  return { playMode: play, gmMode: gm, lines, veils, romance };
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
    const table = toTableSettings(data);
    if (!table || typeof data.allow_physical_dice !== 'boolean') return failure(null);
    const gm = await api.rpc('is_campaign_gm', { c: campaignId });
    if (gm.error || typeof gm.data !== 'boolean') return failure(gm.error);
    return {
      ok: true,
      value: {
        ...table,
        allowPhysicalDice: data.allow_physical_dice,
        role: gm.data ? 'gm' : 'player',
      },
    };
  };

  return {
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
        });
        return error ? settingsFailure(error) : readSettings(campaignId);
      }),

    exportAll: () =>
      attempt(async () => {
        const { data, error } = await api.rpc('export_campaigns');
        if (error || !data) return failure(error);
        const exported: ExportedCampaign[] = [];
        for (const row of data) {
          const table = toTableSettings(row);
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
