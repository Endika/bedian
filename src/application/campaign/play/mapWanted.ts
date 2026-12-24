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

/** That the story waits for the map of a place: `seq` tells one time it was asked for from another. */
export type MapRequest = {
  seq: number;
  placeId: string;
  /** The tokens of the people of the story who go with the party. */
  companionIds: readonly string[];
};

/** The last time the story asked for a map, or null when it has not since the session began. */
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

/** The place the story waits for, or null when it has a map by now or is no longer in the dossier. */
export function placeWithoutMap(
  dossier: Dossier,
  placeId: string,
  owned: readonly MapSummary[],
): DossierPlace | null {
  const place = dossier.places.find(({ id }) => id === placeId);
  return place && placeMapState(place.mapId, owned).kind !== 'linked' ? place : null;
}

/** The trip to a place of the dossier that is drawn by `mapId`: to the first scene that holds it, if any does. */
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
  /** Takes the table and the party to the place. */
  travel(trip: Trip): Promise<SceneOutcome>;
};

/** Gives a place its map in the dossier, as it is now, and takes the party there. */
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
