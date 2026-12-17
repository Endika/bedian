import type { Dossier, DossierEncounter } from '../../../domain/campaign/dossier/Dossier';
import type { MapSummary } from '../../board/MapRepository';
import { sceneLabel } from './linkSceneMap';

/** A place of the scene the group can be taken to: its map is in the library. */
export type BarPlace = {
  id: string;
  name: string;
  mapId: string;
  /** The encounters of the place that name foes, in the dossier's order. */
  encounters: DossierEncounter[];
};

/** What the bar over the table shows of the scene the game master has open. */
export type SceneBar = {
  id: string;
  /** Its position in the dossier, counted from 1. */
  number: number;
  total: number;
  title: string;
  previousId: string | null;
  nextId: string | null;
  /** The group is in this scene. */
  here: boolean;
  places: BarPlace[];
  /** The place the table is on, if it is one of the scene's. */
  at: BarPlace | null;
  /** The encounters that can be prepared now: those of the place the table is on, once the group is in the scene. */
  encounters: BarPlace['encounters'];
};

/** A place of a scene as the picker lists it: `mapId` is null when the place has no map in the library. */
export type PickerPlace = BarPlace | (Omit<BarPlace, 'mapId'> & { mapId: null });

export type PickerScene = {
  id: string;
  number: number;
  title: string;
  summary: string;
  /** The group is in this scene. */
  current: boolean;
  places: PickerPlace[];
};

/** The places a scene names that the dossier still has, each with the map it has in the library, if any. */
function placesOf(
  dossier: Dossier,
  placeIds: readonly string[],
  number: number,
  owned: readonly MapSummary[],
): PickerPlace[] {
  return placeIds.flatMap((placeId): PickerPlace[] => {
    const place = dossier.places.find((candidate) => candidate.id === placeId);
    if (!place) return [];
    const encounters = dossier.encounters.filter(
      (encounter) => encounter.placeId === place.id && encounter.foeList.length > 0,
    );
    const name = place.name || sceneLabel(number);
    const mapId =
      place.mapId !== null && owned.some((map) => map.id === place.mapId) ? place.mapId : null;
    return [{ id: place.id, name, mapId, encounters }];
  });
}

const isLinked = (place: PickerPlace): place is BarPlace => place.mapId !== null;

/** Every scene of the dossier in its order, with its places, for the game master to choose where to take the group. */
export function scenePicker(
  dossier: Dossier,
  owned: readonly MapSummary[],
  currentId: string | null,
): PickerScene[] {
  return dossier.scenes.map((scene, index) => ({
    id: scene.id,
    number: index + 1,
    title: scene.title,
    summary: scene.summary,
    current: scene.id === currentId,
    places: placesOf(dossier, scene.placeIds, index + 1, owned),
  }));
}

/**
 * The bar for the scene `openId`, or else the one the group is in, or else the first; none when the dossier has
 * no scenes. `activeMapId` is the map the board of the table was made from.
 */
export function sceneBar(
  dossier: Dossier,
  owned: readonly MapSummary[],
  openId: string | null,
  currentId: string | null,
  activeMapId: string | null,
): SceneBar | null {
  const scenes = dossier.scenes;
  const found = scenes.findIndex((scene) => scene.id === openId);
  const position =
    found >= 0
      ? found
      : Math.max(
          0,
          scenes.findIndex((scene) => scene.id === currentId),
        );
  const scene = scenes[position];
  if (!scene) return null;
  const places = placesOf(dossier, scene.placeIds, position + 1, owned).filter(isLinked);
  const here = scene.id === currentId;
  const at = places.find((place) => place.mapId === activeMapId) ?? null;
  return {
    id: scene.id,
    number: position + 1,
    total: scenes.length,
    title: scene.title,
    previousId: scenes[position - 1]?.id ?? null,
    nextId: scenes[position + 1]?.id ?? null,
    here,
    places,
    at,
    encounters: here && at ? at.encounters : [],
  };
}
