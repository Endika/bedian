import type { TableLink, TableNotice } from './TableEvents';

/** While notices arrive, asking now and then is only a safety net. */
export const LIVE_SAFETY_MS = 30000;

/** How often to ask again: as often as the screen would without notices, unless they are arriving. */
export function askEvery(link: TableLink, everyMs: number): number {
  return link === 'live' ? LIVE_SAFETY_MS : everyMs;
}

/** Whether the notice says the board has gone past the version the screen shows; an older one is old news. */
export function movesBoard(notice: TableNotice, boardId: string, shownVersion: number): boolean {
  return notice.kind === 'board' && notice.boardId === boardId && notice.version > shownVersion;
}

/** Whether the list of boards of the table is out of date: boards came or went, or one is not in it. */
export function changesBoardList(notice: TableNotice, knownIds: readonly string[]): boolean {
  return (
    notice.kind === 'boards' || (notice.kind === 'board' && !knownIds.includes(notice.boardId))
  );
}

export function isNoticeOf(kind: TableNotice['kind']): (notice: TableNotice) => boolean {
  return (notice) => notice.kind === kind;
}

/** Whether what the notice tells of may have changed the sheet of a character: a fight, or something told at the table. */
export const changesSheets = ({ kind }: TableNotice): boolean =>
  kind === 'combat' || kind === 'events';
