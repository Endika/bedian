// Generated from src/infrastructure/supabase/serverPlaceSource.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { castOfPlace } from '../../domain/campaign/dossier/castOf.ts';
import type { Dossier } from '../../domain/campaign/dossier/Dossier.ts';
import { parseDossier } from '../../domain/campaign/dossier/parseDossier.ts';
import type { StoryCast } from '../../server/ai/companionDraftPorts.ts';
import type { PlaceSource } from '../../server/ai/placeTravel.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/** The slice of a service-role Supabase client that reads the dossier of a campaign. */
export type ServerPlaceApi = {
  from(table: 'campaign_dossiers'): {
    select(columns: 'data'): {
      eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<{ data: unknown }> };
    };
  };
};

/** The dossier of a campaign, or null when it has none or none that can be read. */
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

/** The names of the people of the dossier; one that is not there or cannot be read has nobody. */
export function createServerStoryCast(api: ServerPlaceApi): StoryCast {
  return {
    async names(campaignId) {
      const dossier = await dossierOf(api, campaignId);
      return dossier === null ? [] : dossier.npcs.map(({ name }) => name);
    },
  };
}

/** The places of the dossier a campaign is played with. A dossier that is not there or cannot be read has no places. */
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
