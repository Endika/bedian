import { castOfPlace } from '../../domain/campaign/dossier/castOf';
import { parseDossier } from '../../domain/campaign/dossier/parseDossier';
import type { PlaceSource } from '../../server/ai/placeTravel';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/** The slice of a service-role Supabase client that reads the dossier of a campaign. */
export type ServerPlaceApi = {
  from(table: 'campaign_dossiers'): {
    select(columns: 'data'): {
      eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<{ data: unknown }> };
    };
  };
};

/** The places of the dossier a campaign is played with. A dossier that is not there or cannot be read has no places. */
export function createServerPlaceSource(api: ServerPlaceApi): PlaceSource {
  return {
    async find(campaignId, placeId) {
      const { data, error } = await api
        .from('campaign_dossiers')
        .select('data')
        .eq('campaign_id', campaignId)
        .maybeSingle();
      if (error) throw new Error('dossier lookup failed');
      if (!data) return null;
      const parsed = parseDossier(data.data);
      if (!parsed.ok) return null;
      const { places, encounters } = parsed.dossier;
      const place = places.find(({ id }) => id === placeId);
      if (!place) return null;
      const foes = encounters
        .filter((encounter) => encounter.placeId === placeId)
        .flatMap(({ foeList }) => foeList);
      return {
        name: place.name,
        mapId: place.mapId,
        foes,
        people: castOfPlace(parsed.dossier, placeId),
      };
    },
  };
}
