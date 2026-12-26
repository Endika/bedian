import type {
  Dossier,
  DossierEncounter,
  DossierPlace,
} from '../../../domain/campaign/dossier/Dossier';
import type { MapSummary } from '../../board/MapRepository';
import { type PlaceMapState, placeMapState } from '../dossier/placeMap';

export type SceneCard = {
  id: string;
  number: number;
  title: string;
  summary: string;
  place: DossierPlace | null;
  map: PlaceMapState;
  encounters: DossierEncounter[];
  current: boolean;
};

/** The first with a map, else the first still in the dossier. */
function placeOf(dossier: Dossier, placeIds: readonly string[]): DossierPlace | null {
  const places = placeIds
    .map((id) => dossier.places.find((place) => place.id === id))
    .filter((place): place is DossierPlace => place !== undefined);
  return places.find((place) => place.mapId !== null) ?? places[0] ?? null;
}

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
