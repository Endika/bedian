import {
  MAP_LIMIT,
  type MapRepository,
  type MapSummary,
  mapTotal,
} from '../../board/MapRepository';
import { mapErrorMessage } from '../../board/messages';

/** What a place has for a map, read against the maps the person owns. */
export type PlaceMapState =
  | { kind: 'none' }
  | { kind: 'linked'; map: MapSummary }
  /** The place names a map that is not in the library any more. */
  | { kind: 'missing' };

export function placeMapState(mapId: string | null, owned: readonly MapSummary[]): PlaceMapState {
  if (mapId === null) return { kind: 'none' };
  const map = owned.find((candidate) => candidate.id === mapId);
  return map ? { kind: 'linked', map } : { kind: 'missing' };
}

/**
 * Why a new map cannot be kept in the library, or null when there is room. Asked before the AI draws,
 * so that a map that would not fit is never paid for.
 */
export async function libraryFullMessage(maps: MapRepository): Promise<string | null> {
  const listing = await maps.list();
  if (!listing.ok) return mapErrorMessage(listing.error);
  return mapTotal(listing.value) >= MAP_LIMIT ? mapErrorMessage('too_many') : null;
}
