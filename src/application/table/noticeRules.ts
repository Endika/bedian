import type { TableNotice } from './TableEvents';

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
