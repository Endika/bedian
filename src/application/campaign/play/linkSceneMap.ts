import type { Dossier } from '../../../domain/campaign/dossier/Dossier';

/**
 * The dossier with the map `mapId` on the place `placeId` of the scene `sceneId`. A scene that names no
 * place gets one, called after the scene, so that the map has somewhere to be; so does one whose places
 * are gone. A scene that is not there changes nothing.
 */
export function linkSceneMap(
  dossier: Dossier,
  sceneId: string,
  placeId: string,
  mapId: string,
): Dossier {
  const scene = dossier.scenes.find((candidate) => candidate.id === sceneId);
  if (!scene) return dossier;
  if (dossier.places.some((place) => place.id === placeId)) {
    return {
      ...dossier,
      places: dossier.places.map((place) => (place.id === placeId ? { ...place, mapId } : place)),
    };
  }
  return {
    ...dossier,
    places: [
      ...dossier.places,
      { id: placeId, name: scene.title, description: '', secret: '', mapId },
    ],
    scenes: dossier.scenes.map((candidate) =>
      candidate.id === sceneId
        ? { ...candidate, placeIds: [...candidate.placeIds, placeId] }
        : candidate,
    ),
  };
}

/** The dossier with a scene made up at the table: a scene and its place, named alike, with the map if there is one. */
export function withImprovisedScene(
  dossier: Dossier,
  made: { sceneId: string; placeId: string; name: string; mapId: string | null },
): Dossier {
  const { sceneId, placeId, name, mapId } = made;
  return {
    ...dossier,
    places: [...dossier.places, { id: placeId, name, description: '', secret: '', mapId }],
    scenes: [...dossier.scenes, { id: sceneId, title: name, summary: '', placeIds: [placeId] }],
  };
}
