import type { Dossier } from '../../../domain/campaign/dossier/Dossier';

/** What a place made for a scene is called until the game master names it: never the title, which may give the scene away. */
export const sceneLabel = (number: number): string => `Escena ${number}`;

/** The dossier with the map `mapId` on the place `placeId`. */
export const withPlaceMap = (dossier: Dossier, placeId: string, mapId: string): Dossier => ({
  ...dossier,
  places: dossier.places.map((place) => (place.id === placeId ? { ...place, mapId } : place)),
});

/**
 * The dossier with the map `mapId` on the place `placeId` of the scene `sceneId`. A scene that names no
 * place gets one, called «Escena N» after its position so that nothing of the scene's own title or summary
 * is made visible by it, so that the map has somewhere to be; so does one whose places are gone. A scene
 * that is not there changes nothing.
 */
export function linkSceneMap(
  dossier: Dossier,
  sceneId: string,
  placeId: string,
  mapId: string,
): Dossier {
  const position = dossier.scenes.findIndex((candidate) => candidate.id === sceneId);
  if (position < 0) return dossier;
  if (dossier.places.some((place) => place.id === placeId)) {
    return withPlaceMap(dossier, placeId, mapId);
  }
  return {
    ...dossier,
    places: [
      ...dossier.places,
      { id: placeId, name: sceneLabel(position + 1), description: '', secret: '', mapId },
    ],
    scenes: dossier.scenes.map((candidate) =>
      candidate.id === sceneId
        ? { ...candidate, placeIds: [...candidate.placeIds, placeId] }
        : candidate,
    ),
  };
}
