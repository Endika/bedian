import type { ZoneNotice } from '../../domain/board/secrets/noticeAlong';
import type { StoredMark, ZoneMark } from './ports';

/** What of `noticed` is worth writing for a token: each zone it scored better in than the mark it already has for it, if any. */
export function betterMarks(
  noticed: readonly ZoneNotice[],
  stored: readonly StoredMark[],
  tokenId: string,
): ZoneMark[] {
  const kept = new Map(
    stored.filter((mark) => mark.tokenId === tokenId).map(({ zoneId, score }) => [zoneId, score]),
  );
  return noticed
    .filter(({ zoneId, score }) => score > (kept.get(zoneId) ?? Number.NEGATIVE_INFINITY))
    .map(({ zoneId, score, dc }) => ({ zoneId, score, dc }));
}

/** Whether any of `noticed` is a zone the token meets the difficulty of now and had not before. */
export function foundNew(
  noticed: readonly ZoneNotice[],
  stored: readonly StoredMark[],
  tokenId: string,
): boolean {
  const known = new Set(
    stored.filter((mark) => mark.tokenId === tokenId && mark.found).map(({ zoneId }) => zoneId),
  );
  return noticed.some(({ found, zoneId }) => found && !known.has(zoneId));
}
