import type { Dossier, DossierEncounter } from '../../../domain/campaign/dossier/Dossier';
import type { MapSummary } from '../../board/MapRepository';
import { sceneLabel } from './linkSceneMap';

export type BarPlace = {
  id: string;
  name: string;
  mapId: string;
  encounters: DossierEncounter[];
};

export type SceneBar = {
  id: string;
  number: number;
  total: number;
  title: string;
  previousId: string | null;
  nextId: string | null;
  here: boolean;
  /** Its scene's title, else the board's name, else null. */
  group: string | null;
  places: BarPlace[];
  at: BarPlace | null;
  encounters: BarPlace['encounters'];
};

/**
 * `currentId` if a place of it is the board's map, else the first such scene: the noted one does
 * not count once the table moved on.
 */
export function groupSceneId(
  dossier: Dossier,
  currentId: string | null,
  activeMapId: string | null,
): string | null {
  const holds = (scene: Dossier['scenes'][number]) =>
    scene.placeIds.some(
      (placeId) => dossier.places.find((place) => place.id === placeId)?.mapId === activeMapId,
    );
  if (activeMapId === null) return null;
  const noted = dossier.scenes.find((scene) => scene.id === currentId);
  if (noted && holds(noted)) return noted.id;
  return dossier.scenes.find(holds)?.id ?? null;
}

/** `mapId` null: no map in the library. */
export type PickerPlace = BarPlace | (Omit<BarPlace, 'mapId'> & { mapId: null });

export type PickerScene = {
  id: string;
  number: number;
  title: string;
  summary: string;
  current: boolean;
  places: PickerPlace[];
};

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
    const mapId = owned.some((map) => map.id === place.mapId) ? place.mapId : null;
    return [{ id: place.id, name, mapId, encounters }];
  });
}

const isLinked = (place: PickerPlace): place is BarPlace => place.mapId !== null;

/** `position` counts from 1. */
export type NextStop = { scene: PickerScene; place: BarPlace | null };

export function nextStop(scenes: readonly PickerScene[], position: number): NextStop | null {
  const scene = scenes[position];
  return scene ? { scene, place: scene.places.find(isLinked) ?? null } : null;
}

export function scenePicker(
  dossier: Dossier,
  owned: readonly MapSummary[],
  groupId: string | null,
): PickerScene[] {
  return dossier.scenes.map((scene, index) => ({
    id: scene.id,
    number: index + 1,
    title: scene.title,
    summary: scene.summary,
    current: scene.id === groupId,
    places: placesOf(dossier, scene.placeIds, index + 1, owned),
  }));
}

/**
 * `openId`, else the group's scene, else the first; none with no scenes. `activeMapId` is the map
 * the table's board came from.
 */
export function sceneBar(
  dossier: Dossier,
  owned: readonly MapSummary[],
  openId: string | null,
  currentId: string | null,
  activeMapId: string | null,
  activeBoardName: string | null,
): SceneBar | null {
  const scenes = dossier.scenes;
  const groupId = groupSceneId(dossier, currentId, activeMapId);
  const found = scenes.findIndex((scene) => scene.id === openId);
  const position =
    found >= 0
      ? found
      : Math.max(
          0,
          scenes.findIndex((scene) => scene.id === groupId),
        );
  const scene = scenes[position];
  if (!scene) return null;
  const places = placesOf(dossier, scene.placeIds, position + 1, owned).filter(isLinked);
  const here = scene.id === groupId;
  const at = places.find((place) => place.mapId === activeMapId) ?? null;
  return {
    id: scene.id,
    number: position + 1,
    total: scenes.length,
    title: scene.title,
    previousId: scenes[position - 1]?.id ?? null,
    nextId: scenes[position + 1]?.id ?? null,
    here,
    group: scenes.find((candidate) => candidate.id === groupId)?.title ?? activeBoardName,
    places,
    at,
    encounters: here && at ? at.encounters : [],
  };
}
