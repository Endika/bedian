import type { PersonOfStory } from '../../../domain/board/encounter/peopleToPlace';
import type { DossierEncounter } from '../../../domain/campaign/dossier/Dossier';
import type { GmMode } from '../../../domain/campaign/tableSettings';
import type { MonsterIndexEntry } from '../../../domain/rules/RuleProfile';
import type { BoardGateway } from '../../board/BoardGateway';
import type { CompendiumRepository } from '../../compendium/CompendiumRepository';
import type { DossierRepository } from '../dossier/DossierRepository';
import { bringGroupToMap, noteScene, type SceneOutcome } from './bringGroup';
import { type EncounterToPrepare, prepareOnArrival } from './prepareEncounter';

/** Where the group goes: the map of a place of a scene, with the encounters that place holds and the people of the scene. */
export type Trip = {
  /** Null for a place that no scene holds. */
  sceneId: string | null;
  mapId: string;
  placeName: string;
  encounters: readonly DossierEncounter[];
  people: readonly PersonOfStory[];
  /** The tokens of the people of the story who come along with the group. */
  companionIds?: readonly string[];
};

/** The foes of these encounters and these people, to be put on the board of the place the map draws. */
export const placeEncounters = (
  place: Pick<Trip, 'mapId' | 'placeName'>,
  encounters: readonly DossierEncounter[],
  people: readonly PersonOfStory[],
): EncounterToPrepare => ({
  foeList: encounters.flatMap(({ foeList }) => foeList),
  people,
  placeName: place.placeName,
  mapId: place.mapId,
});

/** The creatures of the bestiary, or none when they cannot be had: the table still moves, and says which foes it could not place. */
export async function monstersOrNone(
  compendium: CompendiumRepository,
): Promise<readonly MonsterIndexEntry[]> {
  try {
    return (await compendium.monsters()).entries;
  } catch {
    return [];
  }
}

/**
 * Takes the table to the place of a scene with the group, and notes the scene as the one the group is in.
 * With the AI as game master nobody puts its foes and its people on the board, so they are put as the group arrives.
 */
export async function travel(
  services: { board: BoardGateway; dossiers: DossierRepository },
  campaignId: string,
  trip: Trip,
  mode: { gmMode: GmMode | null; monsters: readonly MonsterIndexEntry[] },
): Promise<SceneOutcome> {
  const arrived = await bringGroupToMap(services.board, campaignId, trip.mapId, trip.companionIds);
  return noteScene(
    services.dossiers,
    campaignId,
    trip.sceneId,
    mode.gmMode === 'ia'
      ? await prepareOnArrival(
          services.board,
          campaignId,
          arrived,
          placeEncounters(trip, trip.encounters, trip.people),
          mode.monsters,
        )
      : arrived,
  );
}
