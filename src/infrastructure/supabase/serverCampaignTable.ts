import type { CampaignTables } from '../../server/ai/dossierPorts';
import { type TableSettingsColumns, tableSettingsFromRow } from './tableSettingsRow';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

export type CampaignTableRow = TableSettingsColumns & { profile_id: string };

const COLUMNS =
  'profile_id, play_mode, gm_mode, lines, veils, romance, distance_unit, reply_length, bar_colors';

export type ServerCampaignApi = {
  from(table: 'campaigns'): {
    select(columns: typeof COLUMNS): {
      eq(column: 'id', value: string): { maybeSingle(): Reply<CampaignTableRow> };
    };
  };
};

export function createServerCampaignTables(api: ServerCampaignApi): CampaignTables {
  return {
    async load(campaignId) {
      const { data, error } = await api
        .from('campaigns')
        .select(COLUMNS)
        .eq('id', campaignId)
        .maybeSingle();
      if (error) throw new Error('campaign lookup failed');
      if (!data) return null;
      const tableSettings = tableSettingsFromRow(data);
      if (tableSettings === null) throw new Error('campaign settings are not valid');
      return { profileId: data.profile_id, tableSettings };
    },
  };
}
