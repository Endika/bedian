// Generated from src/domain/campaign/dossier/castOf.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Dossier, DossierScene } from './Dossier.ts';

const namesIn = (dossier: Dossier, scene: DossierScene | undefined): string[] =>
  dossier.npcs
    .filter(({ id, name }) => scene?.npcIds.includes(id) && name.trim() !== '')
    .map(({ name }) => name.trim());

/** The names of the people of the dossier who appear in a scene. */
export const castOfScene = (dossier: Dossier, sceneId: string): string[] =>
  namesIn(
    dossier,
    dossier.scenes.find(({ id }) => id === sceneId),
  );

/** The names of the people who are in a place when the party first gets there: those of the first scene it holds. */
export const castOfPlace = (dossier: Dossier, placeId: string): string[] =>
  namesIn(
    dossier,
    dossier.scenes.find(({ placeIds }) => placeIds.includes(placeId)),
  );
