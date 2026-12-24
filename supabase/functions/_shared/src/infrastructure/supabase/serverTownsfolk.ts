// Generated from src/infrastructure/supabase/serverTownsfolk.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { parseTown, type Town } from '../../domain/ambient/Town.ts';
import { parseDossier } from '../../domain/campaign/dossier/parseDossier.ts';
import type { Townsfolk } from '../../server/board/ports.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

type TownRow = { place_id: string; data: unknown };

/** The slice of a service-role Supabase client that reads the people of the places of a campaign. */
export type ServerTownsfolkApi = {
  from(table: 'campaign_dossiers'): {
    select(columns: 'data'): {
      eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<{ data: unknown }> };
    };
  };
  from(table: 'place_townsfolk'): {
    select(columns: 'place_id, data'): {
      eq(column: 'campaign_id', value: string): Reply<TownRow[]>;
    };
  };
};

/** The people of the places of a campaign. Those of a place that cannot be read are as if nobody had written them. */
export function createServerTownsfolk(api: ServerTownsfolkApi): Townsfolk {
  async function townsOf(campaignId: string): Promise<{ placeId: string; town: Town }[]> {
    const { data, error } = await api
      .from('place_townsfolk')
      .select('place_id, data')
      .eq('campaign_id', campaignId);
    if (error || data === null) throw new Error('townsfolk lookup failed');
    return data.flatMap((row) => {
      const town = parseTown(row.data);
      return town ? [{ placeId: row.place_id, town }] : [];
    });
  }

  return {
    async ofCampaign(campaignId) {
      return (await townsOf(campaignId)).flatMap(({ town }) => town.people);
    },
    async ofMap(campaignId, mapId) {
      const towns = await townsOf(campaignId);
      if (towns.length === 0) return [];
      const { data, error } = await api
        .from('campaign_dossiers')
        .select('data')
        .eq('campaign_id', campaignId)
        .maybeSingle();
      if (error) throw new Error('dossier lookup failed');
      const parsed = parseDossier(data?.data);
      if (!parsed.ok) return [];
      const shown = new Set(
        parsed.dossier.places.filter((place) => place.mapId === mapId).map(({ id }) => id),
      );
      return towns.filter(({ placeId }) => shown.has(placeId)).map(({ town }) => town);
    },
  };
}
