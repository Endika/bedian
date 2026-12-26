import { castOfPlace } from '../../domain/campaign/dossier/castOf';
import type { Dossier } from '../../domain/campaign/dossier/Dossier';
import { parseDossier } from '../../domain/campaign/dossier/parseDossier';
import type { StoryCast } from '../../server/ai/companionDraftPorts';
import type { PlaceSource } from '../../server/ai/placeTravel';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

export type ServerPlaceApi = {
  from(table: 'campaign_dossiers'): {
    select(columns: 'data'): {
      eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<{ data: unknown }> };
    };
  };
};

/** Null when there is none or it cannot be read. */
async function dossierOf(api: ServerPlaceApi, campaignId: string): Promise<Dossier | null> {
  const { data, error } = await api
    .from('campaign_dossiers')
    .select('data')
    .eq('campaign_id', campaignId)
    .maybeSingle();
  if (error) throw new Error('dossier lookup failed');
  if (!data) return null;
  const parsed = parseDossier(data.data);
  return parsed.ok ? parsed.dossier : null;
}

/** A missing or unreadable dossier has nobody. */
export function createServerStoryCast(api: ServerPlaceApi): StoryCast {
  return {
    async names(campaignId) {
      const dossier = await dossierOf(api, campaignId);
      return dossier === null ? [] : dossier.npcs.map(({ name }) => name);
    },
  };
}

/** A missing or unreadable dossier has no places. */
export function createServerPlaceSource(api: ServerPlaceApi): PlaceSource {
  return {
    async find(campaignId, placeId) {
      const dossier = await dossierOf(api, campaignId);
      if (dossier === null) return null;
      const { places, encounters } = dossier;
      const place = places.find(({ id }) => id === placeId);
      if (!place) return null;
      const foes = encounters
        .filter((encounter) => encounter.placeId === placeId)
        .flatMap(({ foeList }) => foeList);
      return {
        name: place.name,
        mapId: place.mapId,
        foes,
        people: castOfPlace(dossier, placeId),
      };
    },
  };
}
