import type {
  Dossier,
  DossierEncounter,
  DossierPlace,
} from '../../../domain/campaign/dossier/Dossier';
import type { MapSummary } from '../../board/MapRepository';
import { type PlaceMapState, placeMapState } from '../dossier/placeMap';

/** A scene of the dossier as the play screen shows it: where it happens and what that place has for a map. */
export type SceneCard = {
  id: string;
  /** Its position in the dossier, counted from 1. */
  number: number;
  title: string;
  summary: string;
  /** The place the group is taken to; null when the scene names none. */
  place: DossierPlace | null;
  map: PlaceMapState;
  /** The encounters of the place that name foes, in the dossier's order. */
  encounters: DossierEncounter[];
  /** The group is here now. */
  current: boolean;
};

/**
 * The place of a scene the group goes to: the first one that has a map, or else the first it names that
 * the dossier still has.
 */
function placeOf(dossier: Dossier, placeIds: readonly string[]): DossierPlace | null {
  const places = placeIds
    .map((id) => dossier.places.find((place) => place.id === id))
    .filter((place): place is DossierPlace => place !== undefined);
  return places.find((place) => place.mapId !== null) ?? places[0] ?? null;
}

/** The scenes of the dossier in its order, each with the map of its place read against the maps the person owns. */
export function sceneCards(
  dossier: Dossier,
  owned: readonly MapSummary[],
  currentSceneId: string | null,
): SceneCard[] {
  return dossier.scenes.map((scene, index) => {
    const place = placeOf(dossier, scene.placeIds);
    return {
      id: scene.id,
      number: index + 1,
      title: scene.title,
      summary: scene.summary,
      place,
      map: placeMapState(place?.mapId ?? null, owned),
      encounters:
        place === null
          ? []
          : dossier.encounters.filter(
              (encounter) => encounter.placeId === place.id && encounter.foeList.length > 0,
            ),
      current: scene.id === currentSceneId,
    };
  });
}
