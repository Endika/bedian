// Generated from src/domain/campaign/dossier/castOf.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { PersonOfStory } from '../../board/encounter/peopleToPlace.ts';
import type { Dossier, DossierScene } from './Dossier.ts';

const peopleIn = (dossier: Dossier, scene: DossierScene | undefined): PersonOfStory[] =>
  dossier.npcs
    .filter(({ id, name }) => scene?.npcIds.includes(id) && name.trim() !== '')
    .map(({ name, portrait }) => ({ name: name.trim(), ...(portrait && { portrait }) }));

/** The people of the dossier who appear in a scene. */
export const castOfScene = (dossier: Dossier, sceneId: string): PersonOfStory[] =>
  peopleIn(
    dossier,
    dossier.scenes.find(({ id }) => id === sceneId),
  );

/** The people who are in a place when the party first gets there: those of the first scene it holds. */
export const castOfPlace = (dossier: Dossier, placeId: string): PersonOfStory[] =>
  peopleIn(
    dossier,
    dossier.scenes.find(({ placeIds }) => placeIds.includes(placeId)),
  );
