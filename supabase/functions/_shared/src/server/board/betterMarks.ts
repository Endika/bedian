// Generated from src/server/board/betterMarks.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Zone } from '../../domain/board/GridMap.ts';
import type { ZoneNotice } from '../../domain/board/secrets/noticeAlong.ts';
import type { StoredMark, ZoneMark } from './ports.ts';

const marksBy = (stored: readonly StoredMark[], tokenId: string): Map<string, StoredMark> =>
  new Map(stored.filter((mark) => mark.tokenId === tokenId).map((mark) => [mark.zoneId, mark]));

const placesOf = (hiders: readonly Zone[]): Map<string, readonly number[]> =>
  new Map(hiders.map(({ id, cells }) => [id, cells]));

/** Whether a creature that hides stands now where the token did not notice it; a zone of the map has no place to compare. */
const isElsewhere = (mark: StoredMark, place: readonly number[] | undefined): boolean =>
  place !== undefined && String(place) !== String(mark.cells);

/**
 * What of `noticed` is worth writing for a token: each zone it scored better in than the mark it already has for it, if
 * any, and each of `hiders` that it notices in another place, whose mark keeps the best score and takes the new place.
 */
export function betterMarks(
  noticed: readonly ZoneNotice[],
  stored: readonly StoredMark[],
  tokenId: string,
  hiders: readonly Zone[] = [],
): ZoneMark[] {
  const kept = marksBy(stored, tokenId);
  const places = placesOf(hiders);
  return noticed.flatMap(({ zoneId, score, dc, found }) => {
    const mark = kept.get(zoneId);
    const cells = found ? places.get(zoneId) : undefined;
    if (mark && score <= mark.score && !isElsewhere(mark, cells)) return [];
    return [{ zoneId, score: Math.max(score, mark?.score ?? score), dc, ...(cells && { cells }) }];
  });
}

/** Whether any of `noticed` is a zone the token meets the difficulty of now and had not before, or one of `hiders` in another place. */
export function foundNew(
  noticed: readonly ZoneNotice[],
  stored: readonly StoredMark[],
  tokenId: string,
  hiders: readonly Zone[] = [],
): boolean {
  const kept = marksBy(stored, tokenId);
  const places = placesOf(hiders);
  return noticed.some(({ found, zoneId }) => {
    const mark = kept.get(zoneId);
    return found && (!mark?.found || isElsewhere(mark, places.get(zoneId)));
  });
}
