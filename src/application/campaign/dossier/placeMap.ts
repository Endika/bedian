import { MAP_LIMIT, type MapRepository, type MapSummary } from '../../board/MapRepository';
import { mapErrorMessage } from '../../board/messages';

/** What a place has for a map, read against the maps the person owns. */
export type PlaceMapState =
  | { kind: 'none' }
  | { kind: 'linked'; map: MapSummary }
  /** The place names a map that is not in the library any more. */
  | { kind: 'missing' };

/** The maps of the person, as far as the screen knows them. `total` counts the ones that cannot be read too. */
export type Shelf =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; maps: readonly MapSummary[]; total: number };

export function placeMapState(mapId: string | null, owned: readonly MapSummary[]): PlaceMapState {
  if (mapId === null) return { kind: 'none' };
  const map = owned.find((candidate) => candidate.id === mapId);
  return map ? { kind: 'linked', map } : { kind: 'missing' };
}

/**
 * Why a new map cannot be kept in the library, or null when there is room. Asked before the AI draws,
 * so that a map that would not fit is never paid for. It goes by the shelf the screen already holds,
 * and only reads the library when the shelf is not there; the database refuses a map past the limit
 * all the same.
 */
export async function libraryFullMessage(
  shelf: Shelf,
  maps: MapRepository,
): Promise<string | null> {
  let total: number;
  if (shelf.status === 'ready') total = shelf.total;
  else {
    const outline = await maps.outline();
    if (!outline.ok) return mapErrorMessage(outline.error);
    total = outline.value.total;
  }
  return total >= MAP_LIMIT ? mapErrorMessage('too_many') : null;
}
