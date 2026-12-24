// Generated from src/server/ai/placeTravel.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { PersonOfStory } from '../../domain/board/encounter/peopleToPlace.ts';
import type { DossierFoe } from '../../domain/campaign/dossier/Dossier.ts';
import type { GoToMapReply } from '../board/goToMapHandler.ts';
import type { BoardStore } from '../board/ports.ts';
import type { PreparedPlace } from '../board/preparePlace.ts';
import type { TransferReply } from '../board/transferHandler.ts';

/** What the dossier says of a place. */
export type DossierPlace = {
  name: string;
  /** The map of the library that shows it, if it has one. */
  mapId: string | null;
  /** The foes of all its encounters. */
  foes: readonly DossierFoe[];
  /** The names of the people who are there when the party first arrives. */
  people: readonly PersonOfStory[];
};

export type PlaceSource = {
  /** The place of the campaign's dossier with that id, or null when the dossier has none, or none that can be read. */
  find(campaignId: string, placeId: string): Promise<DossierPlace | null>;
};

export type TravelError =
  | 'place_not_found'
  | 'place_has_no_map'
  | 'already_here'
  | 'board_not_found'
  | Extract<GoToMapReply, { ok: false }>['error'];

export type TravelReply =
  | {
      ok: true;
      boardId: string;
      created: boolean;
      /** How many tokens came along; none when the party could not be brought, which `stayed` says why. */
      moved: number;
      stayed?: Extract<TransferReply, { ok: false }>['error'];
      /** What became of the foes and the people of the place on its new board; absent when it has none to put. */
      prepared?: PreparedPlace;
    }
  | { ok: false; error: TravelError };

export type PlaceTravelDeps = {
  places: PlaceSource;
  boards: Pick<BoardStore, 'load'>;
  /** The go-to-map use case a person goes through. */
  goToMap(userId: string, body: unknown): Promise<GoToMapReply>;
  /** Tells whoever runs the table that the story wants to go to a place that has no map. */
  askForMap(campaignId: string, placeId: string, companionIds: readonly string[]): Promise<void>;
  /** The use case that brings the group to a board. */
  transfer(userId: string, body: unknown): Promise<TransferReply>;
  /** Puts the foes and the people of a place on its board. */
  prepare(userId: string, boardId: string, place: DossierPlace): Promise<PreparedPlace>;
};

/**
 * Takes the table to the place of the dossier, as the game master of the campaign: the board made from
 * its map becomes the one the campaign plays on, and the party comes along from `fromBoardId` with the people of
 * the story in `companionIds`. A party
 * that cannot be brought leaves the table where the place is and says why in `stayed`, as it does for a person.
 * The foes and the people of the place are put on a board that is new, once the party is there so that they keep away from it; one
 * that was there already is left as it is, for what stands on it may be what is left of a fight.
 * A place with no map, or whose map is not in the library any more, is asked for and the party stays until it is there;
 * who goes along is kept with the request, for the trip that follows.
 */
export function createPlaceTravel(deps: PlaceTravelDeps) {
  return async (
    userId: string,
    campaignId: string,
    fromBoardId: string,
    placeId: string,
    companionIds: readonly string[],
  ): Promise<TravelReply> => {
    const place = await deps.places.find(campaignId, placeId);
    if (place === null) return { ok: false, error: 'place_not_found' };
    const noMap = async (): Promise<TravelReply> => {
      const from = await deps.boards.load(fromBoardId);
      const people = from?.tokens.map(({ id }) => id).filter((id) => companionIds.includes(id));
      await deps.askForMap(campaignId, placeId, people ?? []);
      return { ok: false, error: 'place_has_no_map' };
    };
    if (place.mapId === null) return noMap();
    const went = await deps.goToMap(userId, { campaignId, mapId: place.mapId });
    if (!went.ok) return went.error === 'map_not_found' ? noMap() : went;
    if (went.boardId === fromBoardId) return { ok: false, error: 'already_here' };
    const board = await deps.boards.load(went.boardId);
    if (!board) return { ok: false, error: 'board_not_found' };
    const brought = await deps.transfer(userId, {
      boardId: board.id,
      version: board.version,
      fromBoardId,
      companionIds,
    });
    const { boardId, created } = went;
    return {
      ok: true,
      boardId,
      created,
      ...(brought.ok ? { moved: brought.moved } : { moved: 0, stayed: brought.error }),
      ...(created && place.foes.length + place.people.length > 0
        ? { prepared: await deps.prepare(userId, boardId, place) }
        : {}),
    };
  };
}
