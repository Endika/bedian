// Generated from src/infrastructure/supabase/serverCampaignTable.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CampaignTables } from '../../server/ai/dossierPorts.ts';
import { type TableSettingsColumns, tableSettingsFromRow } from './tableSettingsRow.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

export type CampaignTableRow = TableSettingsColumns & { profile_id: string };

const COLUMNS =
  'profile_id, play_mode, gm_mode, lines, veils, romance, distance_unit, reply_length, bar_colors';

/** The slice of a service-role Supabase client that reads what a campaign is played with. */
export type ServerCampaignApi = {
  from(table: 'campaigns'): {
    select(columns: typeof COLUMNS): {
      eq(column: 'id', value: string): { maybeSingle(): Reply<CampaignTableRow> };
    };
  };
};

/** The rule profile and the table settings of a campaign, as the database holds them. */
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
