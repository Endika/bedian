// Generated from src/server/ai/placeTravel.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { PersonOfStory } from '../../domain/board/encounter/peopleToPlace.ts';
import type { DossierFoe } from '../../domain/campaign/dossier/Dossier.ts';
import type { GoToMapReply } from '../board/goToMapHandler.ts';
import type { BoardReader } from '../board/ports.ts';
import type { PreparedPlace } from '../board/preparePlace.ts';
import type { TransferReply } from '../board/transferHandler.ts';

export type DossierPlace = {
  name: string;
  mapId: string | null;
  /** Of all its encounters. */
  foes: readonly DossierFoe[];
  /** There when the party first arrives. */
  people: readonly PersonOfStory[];
};

export type PlaceSource = {
  /** Null when the dossier has no such place, or none that can be read. */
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
      /** `moved` is 0 when the party could not be brought; `stayed` says why. */
      moved: number;
      stayed?: Extract<TransferReply, { ok: false }>['error'];
      /** Absent when there is nobody to put on the new board. */
      prepared?: PreparedPlace;
    }
  | { ok: false; error: TravelError };

export type PlaceTravelDeps = {
  places: PlaceSource;
  boards: BoardReader;
  goToMap(userId: string, body: unknown): Promise<GoToMapReply>;
  askForMap(campaignId: string, placeId: string, companionIds: readonly string[]): Promise<void>;
  transfer(userId: string, body: unknown): Promise<TransferReply>;
  prepare(userId: string, boardId: string, place: DossierPlace): Promise<PreparedPlace>;
};

/** Only a new board gets foes and people: an old one may hold what is left of a fight. */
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
