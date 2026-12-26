import type { Dossier } from '../../../domain/campaign/dossier/Dossier';

/** Never the scene's title, which may give it away. */
export const sceneLabel = (number: number): string => `Escena ${number}`;

export const withPlaceMap = (dossier: Dossier, placeId: string, mapId: string): Dossier => ({
  ...dossier,
  places: dossier.places.map((place) => (place.id === placeId ? { ...place, mapId } : place)),
});

/**
 * A scene with no place (or only gone ones) gets «Escena N», so nothing of its title or summary
 * shows. A missing scene changes nothing.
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
