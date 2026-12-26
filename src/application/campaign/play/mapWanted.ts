import { castOfScene } from '../../../domain/campaign/dossier/castOf';
import type { Dossier, DossierPlace } from '../../../domain/campaign/dossier/Dossier';
import type { MapSummary } from '../../board/MapRepository';
import type { GameEvent } from '../../gamelog/GameEvent';
import type { DossierRepository } from '../dossier/DossierRepository';
import { dossierErrorMessage } from '../dossier/dossierMessages';
import { placeMapState } from '../dossier/placeMap';
import type { SceneOutcome } from './bringGroup';
import { withPlaceMap } from './linkSceneMap';
import { saveScenes } from './saveScenes';
import type { Trip } from './travel';

export const PLACE_GONE_MESSAGE = 'Ese lugar ya no está en el dosier de la campaña.';

export type MapRequest = {
  seq: number;
  placeId: string;
  companionIds: readonly string[];
};

export function lastMapRequest(events: readonly GameEvent[]): MapRequest | null {
  const last = events
    .filter(
      ({ content }) =>
        content.kind === 'map_wanted' || (content.kind === 'session' && content.step === 'start'),
    )
    .at(-1);
  return last?.content.kind === 'map_wanted'
    ? { seq: last.seq, placeId: last.content.placeId, companionIds: last.content.companionIds }
    : null;
}

/** Null when it has a map by now or is gone from the dossier. */
export function placeWithoutMap(
  dossier: Dossier,
  placeId: string,
  owned: readonly MapSummary[],
): DossierPlace | null {
  const place = dossier.places.find(({ id }) => id === placeId);
  return place && placeMapState(place.mapId, owned).kind !== 'linked' ? place : null;
}

function tripTo(
  dossier: Dossier,
  place: DossierPlace,
  mapId: string,
  companionIds: readonly string[],
): Trip {
  const scene = dossier.scenes.find(({ placeIds }) => placeIds.includes(place.id));
  return {
    sceneId: scene?.id ?? null,
    mapId,
    placeName: place.name,
    encounters: dossier.encounters.filter(({ placeId }) => placeId === place.id),
    people: scene ? castOfScene(dossier, scene.id) : [],
    companionIds,
  };
}

export type GiveMapDeps = {
  dossiers: DossierRepository;
  travel(trip: Trip): Promise<SceneOutcome>;
};

export async function giveMapAndGo(
  { dossiers, travel }: GiveMapDeps,
  campaignId: string,
  placeId: string,
  mapId: string,
  companionIds: readonly string[] = [],
): Promise<{ ok: true; boardId: string | null } | { ok: false; message: string }> {
  const stored = await dossiers.load(campaignId);
  if (!stored.ok) return { ok: false, message: dossierErrorMessage(stored.error) };
  const held = stored.value;
  if (!held?.dossier) return { ok: false, message: PLACE_GONE_MESSAGE };
  const { dossier } = held;
  const place = dossier.places.find(({ id }) => id === placeId);
  if (!place) return { ok: false, message: PLACE_GONE_MESSAGE };
  const saved = await saveScenes(
    dossiers,
    campaignId,
    withPlaceMap(dossier, placeId, mapId),
    held.version,
  );
  if (!saved.ok) return saved;
  const went = await travel(tripTo(dossier, place, mapId, companionIds));
  return went.ok
    ? { ok: true, boardId: went.arrival?.boardId ?? null }
    : { ok: false, message: went.message };
}
