import type { TableLink, TableNotice } from './TableEvents';

/** While notices arrive, asking is only a safety net. */
export const LIVE_SAFETY_MS = 30000;

/** Slower only while notices arrive. */
export function askEvery(link: TableLink, everyMs: number): number {
  return link === 'live' ? LIVE_SAFETY_MS : everyMs;
}

/** An older version is old news. */
export function movesBoard(notice: TableNotice, boardId: string, shownVersion: number): boolean {
  return notice.kind === 'board' && notice.boardId === boardId && notice.version > shownVersion;
}

/** Boards came or went, or one is unknown. */
export function changesBoardList(notice: TableNotice, knownIds: readonly string[]): boolean {
  return (
    notice.kind === 'boards' || (notice.kind === 'board' && !knownIds.includes(notice.boardId))
  );
}

export function isNoticeOf(kind: TableNotice['kind']): (notice: TableNotice) => boolean {
  return (notice) => notice.kind === kind;
}

/** A fight or something told may change a sheet. */
export const changesSheets = ({ kind }: TableNotice): boolean =>
  kind === 'combat' || kind === 'events';
