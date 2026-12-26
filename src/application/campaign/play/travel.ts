import type { PersonOfStory } from '../../../domain/board/encounter/peopleToPlace';
import type { DossierEncounter } from '../../../domain/campaign/dossier/Dossier';
import type { GmMode } from '../../../domain/campaign/tableSettings';
import type { MonsterIndexEntry } from '../../../domain/rules/RuleProfile';
import type { BoardGateway } from '../../board/BoardGateway';
import type { CompendiumRepository } from '../../compendium/CompendiumRepository';
import type { DossierRepository } from '../dossier/DossierRepository';
import { bringGroupToMap, noteScene, type SceneOutcome } from './bringGroup';
import { type EncounterToPrepare, prepareOnArrival } from './prepareEncounter';

export type Trip = {
  sceneId: string | null;
  mapId: string;
  placeName: string;
  encounters: readonly DossierEncounter[];
  people: readonly PersonOfStory[];
  companionIds?: readonly string[];
};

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

/** Without them the table still moves and says which foes it could not place. */
export async function monstersOrNone(
  compendium: CompendiumRepository,
): Promise<readonly MonsterIndexEntry[]> {
  try {
    return (await compendium.monsters()).entries;
  } catch {
    return [];
  }
}

/** With an AI game master, foes and people are put as the group arrives. */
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
