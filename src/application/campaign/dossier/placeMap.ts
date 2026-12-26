import { MAP_LIMIT, type MapRepository, type MapSummary } from '../../board/MapRepository';
import { mapErrorMessage } from '../../board/messages';

export type PlaceMapState =
  | { kind: 'none' }
  | { kind: 'linked'; map: MapSummary }
  /** Names a map no longer in the library. */
  | { kind: 'missing' };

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
 * Asked before the AI draws, so a map that would not fit is never paid for. The database enforces
 * the limit anyway.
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
