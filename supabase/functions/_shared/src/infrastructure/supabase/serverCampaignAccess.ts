// Generated from src/infrastructure/supabase/serverCampaignAccess.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardRole } from '../../server/board/playerView.ts';
import type { CampaignProfiles, CampaignRoles, SeatHolders } from '../../server/board/ports.ts';
import type { Reply } from './boardReply.ts';

/**
 * The slice of a service-role Supabase client it uses. It bypasses row level security, so it must
 * only ever be built inside an Edge Function, never in the browser bundle.
 */
export type ServerCampaignAccessApi = {
  from(table: 'campaign_members'): {
    select(columns: 'role'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        eq(column: 'user_id', value: string): { maybeSingle(): Reply<{ role: string }> };
      };
    };
  };
  from(table: 'campaign_seats'): {
    select(columns: 'id'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        eq(column: 'user_id', value: string): { limit(count: 1): Reply<{ id: string }[]> };
      };
    };
  };
  from(table: 'campaigns'): {
    select(columns: 'profile_id'): {
      eq(column: 'id', value: string): { maybeSingle(): Reply<{ profile_id: string }> };
    };
  };
};

export function createServerRoles(api: ServerCampaignAccessApi): CampaignRoles {
  return {
    async roleOf(campaignId, userId): Promise<BoardRole | null> {
      const { data, error } = await api
        .from('campaign_members')
        .select('role')
        .eq('campaign_id', campaignId)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw new Error('membership lookup failed');
      return data?.role === 'gm' || data?.role === 'player' ? data.role : null;
    },
  };
}

export function createServerSeatHolders(api: ServerCampaignAccessApi): SeatHolders {
  return {
    async holdsSeat(campaignId, userId) {
      const { data, error } = await api
        .from('campaign_seats')
        .select('id')
        .eq('campaign_id', campaignId)
        .eq('user_id', userId)
        .limit(1);
      if (error) throw new Error('seat lookup failed');
      return (data?.length ?? 0) > 0;
    },
  };
}

export function createServerProfiles(api: ServerCampaignAccessApi): CampaignProfiles {
  return {
    async profileOf(campaignId) {
      const { data, error } = await api
        .from('campaigns')
        .select('profile_id')
        .eq('id', campaignId)
        .maybeSingle();
      if (error) throw new Error('campaign lookup failed');
      return data?.profile_id ?? null;
    },
  };
}
